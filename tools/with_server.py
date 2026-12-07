#!/usr/bin/env python3
"""
Start one or more servers, wait for them to be ready, run a command, then clean up.

Usage:
    # Single server
    python scripts/with_server.py --server "npm run dev" --port 5173 -- python automation.py
    python scripts/with_server.py --server "npm start" --port 3000 -- python test.py

    # Multiple servers
    python scripts/with_server.py \
      --server "cd backend && python server.py" --port 3000 \
      --server "cd frontend && npm run dev" --port 5173 \
      -- python test.py

Behaviour worth knowing:
  * server output goes to a log file in the OS temp folder (a pipe nobody reads fills up and freezes a chatty dev server);
    the last 40 lines are printed when a server fails to start or the command fails
  * a port that already accepts connections before launch is an error (another process owns it: the command would run
    against the wrong server)
  * readiness = the port accepts connections on 127.0.0.1 or ::1 AND the server process is still alive; a server that
    dies during start-up fails at once with its log instead of waiting for --timeout
  * cleanup kills the whole process tree (taskkill /T on Windows, the process group elsewhere) and waits for the
    port to close
"""

import argparse
import os
import signal
import socket
import subprocess
import sys
import tempfile
import time

LOG_TAIL = 40


def port_open(port, timeout=0.5):
    """True when something accepts TCP connections on the port (127.0.0.1 first, then ::1)."""
    for host in ('127.0.0.1', '::1'):
        try:
            with socket.create_connection((host, port), timeout=timeout):
                return True
        except OSError:
            continue
    return False


def tail(path, lines=LOG_TAIL):
    try:
        with open(path, 'rb') as f:
            data = f.read()
    except OSError:
        return '(log okunamadi)'
    text = data.decode('utf-8', errors='replace').replace('\r\n', '\n')
    return '\n'.join(text.rstrip('\n').split('\n')[-lines:])


def show_log(server):
    print(f"--- server {server['index']} ({server['cmd']}) log, last {LOG_TAIL} lines: {server['log']}")
    print(tail(server['log']))
    print('---')
    sys.stdout.flush()


def start_server(index, cmd):
    fd, log_path = tempfile.mkstemp(prefix='ms-with-server-', suffix='.log')
    log = os.fdopen(fd, 'wb')
    kwargs = {'shell': True, 'stdout': log, 'stderr': subprocess.STDOUT, 'stdin': subprocess.DEVNULL}
    if os.name != 'nt':
        kwargs['start_new_session'] = True  # own process group: killpg reaches the real server behind the shell
    process = subprocess.Popen(cmd, **kwargs)
    return {'index': index, 'cmd': cmd, 'process': process, 'log': log_path, 'logfile': log}


def wait_ready(server, port, timeout):
    """'ready' | 'exited' | 'timeout'. A shell that exits 0 while the port is open daemonized the server: ready."""
    process = server['process']
    start = time.time()
    while time.time() - start < timeout:
        code = process.poll()
        if code is not None:
            if code == 0 and port_open(port):
                return 'ready'
            return 'exited'
        if port_open(port):
            return 'ready'
        time.sleep(0.3)
    return 'timeout'


def stop_server(server):
    process = server['process']
    if process.poll() is None:
        try:
            if os.name == 'nt':
                subprocess.run(['taskkill', '/PID', str(process.pid), '/T', '/F'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError, OSError):
            pass
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
    elif os.name != 'nt':
        try:  # the shell is gone but the server (same group) may live on
            os.killpg(process.pid, signal.SIGTERM)
        except (ProcessLookupError, PermissionError, OSError):
            pass
    try:
        server['logfile'].close()
    except OSError:
        pass


def wait_port_closed(port, timeout=5):
    start = time.time()
    while time.time() - start < timeout:
        if not port_open(port, timeout=0.3):
            return True
        time.sleep(0.2)
    return False


def main():
    parser = argparse.ArgumentParser(description='Run command with one or more servers')
    parser.add_argument('--server', action='append', dest='servers', required=True, help='Server command (can be repeated)')
    parser.add_argument('--port', action='append', dest='ports', type=int, required=True, help='Port for each server (must match --server count)')
    parser.add_argument('--timeout', type=int, default=30, help='Timeout in seconds per server (default: 30)')
    parser.add_argument('command', nargs=argparse.REMAINDER, help='Command to run after server(s) ready')

    args = parser.parse_args()

    # Remove the '--' separator if present
    if args.command and args.command[0] == '--':
        args.command = args.command[1:]

    if not args.command:
        print("Error: No command specified to run")
        sys.exit(1)

    if len(args.servers) != len(args.ports):
        print("Error: Number of --server and --port arguments must match")
        sys.exit(1)

    servers = []
    failed = False
    exit_code = 1

    try:
        for i, (cmd, port) in enumerate(zip(args.servers, args.ports)):
            print(f"Starting server {i + 1}/{len(args.servers)}: {cmd}")
            if port_open(port):
                raise RuntimeError(f"Port {port} already accepts connections before launch: another process owns it, "
                                   f"the command would test the wrong server. Stop it or pick another port.")
            server = start_server(i + 1, cmd)
            servers.append({**server, 'port': port})

            print(f"Waiting for server on port {port}...")
            state = wait_ready(server, port, args.timeout)
            if state == 'exited':
                code = server['process'].poll()
                show_log(server)
                raise RuntimeError(f"Server {i + 1} exited with code {code} before port {port} opened")
            if state == 'timeout':
                show_log(server)
                raise RuntimeError(f"Server failed to start on port {port} within {args.timeout}s")
            print(f"Server ready on port {port}")

        print(f"\nAll {len(servers)} server(s) ready")

        print(f"Running: {' '.join(args.command)}\n")
        sys.stdout.flush()
        result = subprocess.run(args.command)
        exit_code = result.returncode
        if exit_code != 0:
            failed = True
            for server in servers:
                show_log(server)
    except RuntimeError as error:
        failed = True
        print(f"Error: {error}")
        exit_code = 1
    finally:
        print(f"\nStopping {len(servers)} server(s)...")
        for server in servers:
            stop_server(server)
            if not wait_port_closed(server['port']):
                print(f"Warning: port {server['port']} is still open after stopping server {server['index']}")
            else:
                print(f"Server {server['index']} stopped")
            if not failed:
                try:
                    os.remove(server['log'])
                except OSError:
                    pass
        print("All servers stopped")

    sys.exit(exit_code)


if __name__ == '__main__':
    main()

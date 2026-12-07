# SYSTEM RULES (paths, plans, isolation, directive logging)

## Canonical binaries (Windows)
- PHP 8.3 `C:\Prolocal\bin\php\php-8.3.18-nts-Win32-vs16-x64\php.exe`; PHP 8.4 `...\php-8.4.5-nts-Win32-vs17-x64\php.exe`
- Composer `C:\Prolocal\bin\composer\composer.bat`; Node `C:\Program Files\nodejs\node.exe`; PowerShell 7 `pwsh`
- Python 3.14 `C:\Users\webtasarimofisim\AppData\Local\Programs\Python\Python314\python.exe`; Prolocal Python `C:\Prolocal\bin\python\python-3.13\python.exe`
- MySQL `C:\Prolocal\bin\mysql\mysql-8.4.3-winx64\bin\mysql.exe`; PostgreSQL `C:\Prolocal\bin\postgresql\pgsql\bin\psql.exe`; Redis `C:\Prolocal\bin\redis\Redis-8.10.1-Windows-x64-msys2\redis-cli.exe`
- Apache `C:\Prolocal\bin\apache\apache\bin\httpd.exe`; Nginx `C:\Prolocal\bin\nginx\nginx-1.27.4\nginx.exe`; DocumentRoot `C:\Prolocal\www`
- BOM tool: `node tools/bom.js --fix <file>` (plugin root, see tools/README.md)

## Plans and output
Keep only finished milestones and the next atomic step in context; no preambles; emit only the tokens the instruction needs. Plan/devir files only when the card says `Plan: PM` (core.md §2, §8).

## Runtime isolation
Plugin state stays inside the plugin and project state stays inside the selected project; no provider-specific tool tree is loaded.

## Live directive logging
Live chat commands follow the owner's CLAUDE.md §8 (takes precedence); `docs/kullanici_talimatlari.md` (core.md §8) is the project-local copy of the same directives.

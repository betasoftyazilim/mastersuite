/**
 * Shared Microsoft SQL Server (MSSQL) helper for master-suite MCP tools (zero npm deps).
 * Parses .env, process.env, URL (mssql:// / sqlserver://), ADO.NET connection strings, and .NET appsettings*.json.
 * Executes bounded, read-only queries via `sqlcmd` with `-X1` (disable commands) and `-x` (disable var expansion).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function readEnvFile(dir) {
  const env = {};
  const file = path.join(dir, '.env');
  if (!fs.existsSync(file)) return env;
  try {
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (k) env[k] = v;
    }
  } catch { /* ignore unreadable .env */ }
  return env;
}

function readAppSettingsConnString(dir) {
  for (const name of ['appsettings.Development.json', 'appsettings.json']) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) continue;
    try {
      const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(raw);
      const cs = parsed && parsed.ConnectionStrings;
      if (!cs || typeof cs !== 'object') continue;
      const candidate = cs.DefaultConnection || cs.SqlServer || cs.Mssql || Object.values(cs).find((v) => typeof v === 'string' && /(?:server|data source)\s*=/i.test(v));
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    } catch { /* ignore invalid JSON */ }
  }
  return '';
}

function parseAdoNetConnString(connStr) {
  const map = {};
  for (const part of String(connStr || '').split(';')) {
    const trimmed = part.trim();
    if (!trimmed || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const k = trimmed.slice(0, idx).trim().toLowerCase();
    const v = trimmed.slice(idx + 1).trim();
    if (k) map[k] = v;
  }
  const server = map.server || map['data source'] || map.addr || map.address || '';
  const database = map.database || map['initial catalog'] || '';
  const user = map['user id'] || map.uid || map.user || '';
  const password = map.password || map.pwd || '';
  const trustedRaw = (map['trusted_connection'] || map['integrated security'] || '').toLowerCase();
  const trusted = trustedRaw === 'true' || trustedRaw === 'yes' || trustedRaw === 'sspi' || trustedRaw === '1';
  const trustCertRaw = (map.trustservercertificate || map['trust server certificate'] || '').toLowerCase();
  const trustCert = trustCertRaw === '' ? true : (trustCertRaw === 'true' || trustCertRaw === 'yes' || trustCertRaw === '1');
  if (!server) return null;
  return { server, database, user, password, trusted: trusted || !user, trustCert };
}

function parseMssqlUrl(urlStr) {
  try {
    const normalized = String(urlStr || '').replace(/^(?:mssql|sqlserver):\/\//i, 'http://');
    const u = new URL(normalized);
    const host = u.hostname;
    if (!host) return null;
    const server = u.port ? `${host},${u.port}` : host;
    const database = decodeURIComponent((u.pathname || '').replace(/^\/+/, ''));
    const user = decodeURIComponent(u.username || '');
    const password = decodeURIComponent(u.password || '');
    const tc = (u.searchParams.get('trustServerCertificate') || u.searchParams.get('trustCert') || '').toLowerCase();
    const trustCert = tc === '' ? true : (tc === 'true' || tc === '1' || tc === 'yes');
    const trusted = !user;
    return { server, database, user, password, trusted, trustCert };
  } catch {
    return null;
  }
}

function resolveMssqlConfig(targetDir, envObj) {
  const env = envObj || readEnvFile(targetDir);
  const url = env.MSSQL_URL || env.SQLSERVER_URL || process.env.MSSQL_URL || process.env.SQLSERVER_URL
    || (/^(?:mssql|sqlserver):\/\//i.test(env.DATABASE_URL || '') ? env.DATABASE_URL : '')
    || (/^(?:mssql|sqlserver):\/\//i.test(process.env.DATABASE_URL || '') ? process.env.DATABASE_URL : '');
  if (url) {
    const parsed = parseMssqlUrl(url);
    if (parsed) return parsed;
  }

  const adoStr = env.MSSQL_CONNECTION_STRING || env.SQLSERVER_CONNECTION_STRING || process.env.MSSQL_CONNECTION_STRING || process.env.SQLSERVER_CONNECTION_STRING || '';
  if (adoStr) {
    const parsed = parseAdoNetConnString(adoStr);
    if (parsed) return parsed;
  }

  const conn = (env.DB_CONNECTION || '').toLowerCase();
  const hasExplicitMssqlEnv = Boolean(env.MSSQL_HOST || env.SQLSERVER_HOST || conn === 'sqlsrv' || conn === 'mssql' || conn === 'sqlserver' || env.DB_PORT === '1433');
  if (hasExplicitMssqlEnv) {
    const rawHost = env.MSSQL_HOST || env.SQLSERVER_HOST || env.DB_HOST || '127.0.0.1';
    const port = env.MSSQL_PORT || env.SQLSERVER_PORT || env.DB_PORT || '';
    const hasPortOrInstance = rawHost.includes(',') || rawHost.includes('\\');
    const server = !hasPortOrInstance && port && port !== '1433' ? `${rawHost},${port}` : rawHost;
    const database = env.MSSQL_DATABASE || env.SQLSERVER_DATABASE || env.DB_DATABASE || env.DB_NAME || '';
    const user = env.MSSQL_USER || env.MSSQL_USERNAME || env.SQLSERVER_USER || env.DB_USERNAME || env.DB_USER || '';
    const password = env.MSSQL_PASSWORD || env.SQLSERVER_PASSWORD || env.DB_PASSWORD || env.DB_PASS || '';
    const trustedRaw = (env.MSSQL_TRUSTED || env.MSSQL_INTEGRATED_SECURITY || '').toLowerCase();
    const trusted = trustedRaw === 'true' || trustedRaw === 'yes' || trustedRaw === '1' || !user;
    const trustCertRaw = (env.MSSQL_TRUST_CERT || env.MSSQL_TRUST_SERVER_CERTIFICATE || '').toLowerCase();
    const trustCert = trustCertRaw === '' ? true : !(trustCertRaw === 'false' || trustCertRaw === '0' || trustCertRaw === 'no');
    return { server, database, user, password, trusted, trustCert };
  }

  const appSettingsStr = readAppSettingsConnString(targetDir);
  if (appSettingsStr) {
    const parsed = parseAdoNetConnString(appSettingsStr);
    if (parsed) return parsed;
  }

  return null;
}

function isMssqlConfigured(targetDir, envObj) {
  return resolveMssqlConfig(targetDir, envObj) !== null;
}

function buildSqlcmdArgs(cfg, sql, opts = {}) {
  const args = ['-S', cfg.server];
  if (cfg.database) args.push('-d', cfg.database);
  if (cfg.trusted || !cfg.user) {
    args.push('-E');
  } else {
    args.push('-U', cfg.user, '-P', cfg.password || '');
  }
  if (cfg.trustCert !== false) args.push('-C');
  args.push('-b', '-W', '-s', '|', '-l', '5', '-t', '12', '-f', '65001', '-x', '-X1', '-r1');
  if (opts.noHeaders) args.push('-h', '-1');
  args.push('-Q', sql);
  return args;
}

function runSqlcmd(cfg, sql, opts = {}) {
  const args = buildSqlcmdArgs(cfg, sql, opts);
  return execFileSync('sqlcmd', args, {
    encoding: 'utf8',
    timeout: opts.timeout || 15000,
    windowsHide: true,
  }).trim();
}

function parseSchemaTable(tableArg) {
  const raw = String(tableArg || '').trim().replace(/^\[|\]$/g, '');
  if (!raw) return { schema: '', table: '' };
  const parts = raw.split('.');
  if (parts.length === 2) {
    return {
      schema: parts[0].replace(/[^a-zA-Z0-9_]/g, ''),
      table: parts[1].replace(/[^a-zA-Z0-9_]/g, ''),
    };
  }
  return { schema: '', table: raw.replace(/[^a-zA-Z0-9_]/g, '') };
}

module.exports = {
  readEnvFile,
  readAppSettingsConnString,
  parseAdoNetConnString,
  parseMssqlUrl,
  resolveMssqlConfig,
  isMssqlConfigured,
  buildSqlcmdArgs,
  runSqlcmd,
  parseSchemaTable,
};

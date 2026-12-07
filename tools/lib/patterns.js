'use strict';

/**
 * Unified static-scan pattern table (replaces lib/forbidden_patterns.js + lib/security_patterns.js).
 * Consumed ONLY by tools/scan.js (and, through it, tools/security.js). BOM / mojibake checks are NOT here
 * (tools/bom.js owns encoding).
 *
 * SEVERITY RULES (explicit — scan.js applies them, nothing is decided ad hoc):
 *   FAIL  = unsafe by construction or provably reachable: a literal secret/credential in source, a
 *           dynamic code/command/SQL string that user input demonstrably reaches ("taint"), an
 *           unsafe-by-design deserializer, a project-forbidden internal ?action= URL.
 *   WARN  = advisory "look at this line": the construct is a smell but safety depends on context scan.js
 *           cannot see (weak hash that may be a checksum, loose equality, SELECT *, a command built from a
 *           variable of unknown origin ...).
 *   `severity` is the default. If `escalate(ctx)` returns true a WARN becomes FAIL. `skip(ctx)` drops a
 *   hit for a documented safe form (see each `safe` note). `context` (regex on the raw line) gates a
 *   pattern to lines that mention a security-relevant word.
 *
 * COMMENT RULES (`mask`): 'raw'  = nothing is ignored (secrets inside comments still leak);
 *                         'text' = comments blanked, string contents kept (SQL / URL / command strings);
 *                         'code' = comments AND string contents blanked (keywords such as eval / ==).
 *
 * ctx handed to skip/escalate: { match, value, line, lineText, before, after, args, region, tainted(str), file }.
 *   args   = rest of the line after the match (comments blanked, strings kept)
 *   region = match text + args (what the call actually receives)
 * Suppress one line with a comment: `scan:ignore` (all) or `scan:ignore=ID1,category` (this or previous line).
 * This file defines the triggers as strings, so it opts out of scanning itself: scan:ignore-file
 */

const CATEGORIES = ['forbidden', 'secrets', 'crypto', 'injection', 'deserialization'];

// file extension -> language key (scan.js lexes comments/strings per language)
const LANG_BY_EXT = {
  '.js': 'js', '.jsx': 'js', '.mjs': 'js', '.cjs': 'js', '.ts': 'js', '.tsx': 'js', '.vue': 'js', '.svelte': 'js',
  '.php': 'php', '.phtml': 'php', '.inc': 'php', '.php5': 'php',
  '.py': 'py', '.rb': 'rb', '.java': 'java', '.kt': 'java', '.kts': 'java', '.go': 'go', '.rs': 'rs', '.cs': 'cs',
  '.c': 'c', '.h': 'c', '.cpp': 'c', '.hpp': 'c', '.cc': 'c',
  '.sql': 'sql', '.sh': 'sh', '.bash': 'sh', '.ps1': 'sh',
  '.html': 'html', '.htm': 'html', '.twig': 'html', '.eta': 'html', '.ejs': 'html', '.njk': 'html', '.hbs': 'html', '.xml': 'html', '.config': 'html', '.xaml': 'html',
  '.env': 'conf', '.yml': 'conf', '.yaml': 'conf', '.ini': 'conf', '.toml': 'conf', '.properties': 'conf', '.conf': 'conf', '.cfg': 'conf',
  '.json': 'json', '.txt': 'text'
};

// Generated/vendored/minified/binary/test paths are decided by lib/filters.js (shared by every scanner), not here.
const PLACEHOLDER_FILE_RE = /\.(?:example|sample|dist|template|tpl)$|\.(?:example|sample)\./i;

// Where user input comes from, per language (used by ctx.tainted()).
const TAINT_SOURCES = {
  php: /\$_(?:GET|POST|REQUEST|COOKIE|FILES)\b|\$_SERVER\s*\[\s*['"](?:QUERY_STRING|REQUEST_URI|PHP_SELF|PATH_INFO|HTTP_\w+)['"]\s*\]|php:\/\/input/,
  js: /\b(?:req|request|ctx|event)\s*\.\s*(?:query|body|params|headers|cookies)\b|process\.argv|\blocation\.(?:search|hash|href)|document\.(?:cookie|URL|referrer)|\buser(?:Input|Name|Data|Cmd|Command|Path|File)?\b|\binput\b|\buntrusted\w*/,
  py: /\brequest\.(?:args|form|GET|POST|json|values|cookies|data|files)\b|\binput\s*\(|sys\.argv|\bflask\.request\b/,
  cs: /\bRequest\.(?:Query|Form|Headers|Cookies|QueryString|Params)\b|\.Text\b|Console\.ReadLine|\bargs\s*\[|\bFromQuery\b/
};
// PHP calls/casts that neutralise an input before it reaches a sink (stripped before taint is tested).
const PHP_SAFE_WRAPPERS = /\b(?:intval|floatval|abs|round|count|strlen|json_encode|htmlspecialchars|htmlentities|escapeshellarg|escapeshellcmd|addslashes|mysqli_real_escape_string|real_escape_string|quote|filter_var|filter_input|basename)\s*\((?:[^()]|\([^()]*\))*\)|\((?:int|float|bool|integer|double)\)\s*\$[\w\[\]'"]+/g;

// ---- helpers shared by pattern callbacks -----------------------------------------------------------
const rx = (src, flags) => new RegExp(src, flags);
const NON_SECRET_VALUE = /^(?:changeme|change[_-]?me|your[_-]?(?:api[_-]?)?(?:key|token|secret|password)(?:[_-]?here)?|x{3,}|\*+|\.{3,}|placeholder|example|sample|test|dummy|none|null|undefined|nil|true|false|todo|tbd|redacted|<[^>]*>|\{\{.*\}\}|\$\{.*\}|\$\w+|%\w+%|%s|\{[\w.]+\}|required.*|nullable.*|sometimes.*|confirmed.*|min:.*|max:.*)$/i;
// Values that are obviously fake (placeholders, demo passwords): NEVER reported, anywhere (engine applies this to every `redact` pattern).
const FAKE_MARKER = /changeme|change[_-]?me|example|dummy|sample|placeholder|\bfake|fake\b|lorem|foobar|your[_-]?(?:api[_-]?)?(?:key|token|secret|pass(?:word)?)|x{4,}|\*{4,}|(?:^|[_-])test(?:ing)?(?:[_-]|$)|(?:test|demo|fake|dummy)[_-]?(?:key|token|secret|pass(?:word)?)|(?:key|token|secret|pass(?:word)?)[_-]?(?:test|demo|here)$|insert[_-]|redacted/i;
const FAKE_WHOLE = /^(?:password\d*|passw0rd\d*|pass(?:word)?123\d*|1234\d*|123456\d*|qwerty\d*|abc123|admin\d*|root|letmein|secret\d*|test\d*|testing\d*|demo\d*|default|guest|user\d*|foo(?:bar)?|bar|baz|welcome\d*|changeit|s3cr3t|my[_-]?(?:secret|password|key|token)|super[_-]?secret|secret[_-]?key|api[_-]?key|token|key|0123456789(?:abcdef)?|abcdef(?:gh)?)$/i;
function isObviouslyFake(v) {
  if (!v) return false;
  return FAKE_WHOLE.test(v) || FAKE_MARKER.test(v) || /^(.)\1{5,}$/.test(v);
}
// Keys that name a UI element / handler / rule rather than hold a secret: PasswordChanged, password_label, passwordField ...
const NON_SECRET_KEY = /(?:changed|click|handler|event|label|placeholder|hint|title|field|input|box|type|mode|style|class|name|id|url|link|route|rules?|regex|pattern|length|min|max|policy|required|error|message|msg)$/i;
function plausibleSecret(v) {
  if (!v || NON_SECRET_VALUE.test(v) || isObviouslyFake(v)) return false;
  if (!/[A-Za-z0-9]/.test(v)) return false;                       // "••••••••", "........"
  if (/^[a-z]+(?:[._-][a-z]+)+$/.test(v)) return false;           // i18n key / slug: auth.password.required
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(v)) return false;    // constant name: DB_PASSWORD
  if (/^(?:\/|\.\/|\.\.\/|https?:|#|@)/.test(v)) return false;    // path / URL / anchor
  return true;
}
// PHP: does the argument string contain a variable/interpolation outside single quotes?
const phpDynamic = (args) => /\$[A-Za-z_{]/.test(String(args).replace(/'(?:\\.|[^'\\])*'/g, "''"));
// Python: f-string, concatenation, % / .format building, or a bare identifier argument
const pyBuilt = (a) => /(?:^|[(,\s])[fF]["']|["']\s*\+|\+\s*["'A-Za-z_]|["']\s*%\s*[(\w]|\.format\s*\(/.test(a);
const pyDynamic = (a) => pyBuilt(a) || /[A-Za-z_]/.test(String(a).replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/g, '""').replace(/^\s*\(/, '').replace(/\)\s*;?\s*$/, ''));
const PASSWORD_CTX = /password|passwd|passphrase|\bpwd\b|secret|credential/i;
// JS template literal whose every ${...} is a SCREAMING_CASE constant -> not attacker controlled
const constOnlyTemplate = (s) => {
  const t = /`[^`]*`/.exec(s);
  if (!t) return false;
  const e = [...t[0].matchAll(/\$\{([^}]*)\}/g)];
  return e.length > 0 && e.every((x) => /^\s*[A-Z][A-Z0-9_]*\s*$/.test(x[1]));
};
const SECURITY_CTX = /token|secret|password|passwd|otp|nonce|salt|csrf|session|api[_-]?key|reset|verif|auth|apikey/i;

// SQL statement head used by the string-built-SQL detectors (case-insensitive, anchored at string start).
const SQL_HEAD = String.raw`\s*(?:SELECT\s[^"'\`]*?\bFROM\b|INSERT\s+INTO\b|UPDATE\s+[\w\`.\[\]"]+\s+SET\b|DELETE\s+FROM\b)`;
// Body of a quoted string that cannot run past its own closing quote (group 1 must be the opening quote).
const BODY = String.raw`(?:(?!\1)[^\n\\]|\\.)*`;
const SQL_TAIL = String.raw`\s*(?:WHERE|AND|SET|VALUES|ORDER\s+BY|GROUP\s+BY|LIMIT|HAVING|LIKE)\b`;

const P = (o) => Object.assign({ severity: 'WARN', mask: 'text', langs: ['*'], valueGroup: 0 }, o);

// =====================================================================================================
const PATTERNS = [
  // ------------------------------------------------------------------ SECRETS (mask raw, any file)
  P({ id: 'SECRET-AWS-ACCESS-KEY', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, skip: (c) => /EXAMPLE/.test(c.match[0]),
    msg: 'AWS access key ID in source', safe: 'AWS docs placeholders containing "EXAMPLE" are ignored; load keys from env/secret store.' }),
  P({ id: 'SECRET-AWS-SECRET-KEY', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true, valueGroup: 1,
    re: /aws_?secret_?access_?key['"]?\s*[:=]\s*['"]?([A-Za-z0-9\/+=]{40})\b/gi, skip: (c) => /EXAMPLE/.test(c.value),
    msg: 'AWS secret access key in source', safe: 'Only 40-char base64-looking values assigned to aws_secret_access_key.' }),
  P({ id: 'SECRET-GOOGLE-API-KEY', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\bAIza[0-9A-Za-z\-_]{35}\b/g, msg: 'Google API key in source', safe: 'Restrict by referrer/IP if it must ship client-side.' }),
  P({ id: 'SECRET-SLACK-TOKEN', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\bxox[baprs]-[0-9A-Za-z-]{10,72}\b/g, msg: 'Slack token in source', safe: 'n/a' }),
  P({ id: 'SECRET-GITHUB-TOKEN', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{50,})\b/g, msg: 'GitHub token in source', safe: 'n/a' }),
  P({ id: 'SECRET-STRIPE-LIVE-KEY', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\b[sr]k_live_[0-9a-zA-Z]{24,}\b/g, msg: 'LIVE Stripe secret/restricted key in source', safe: 'sk_test_/pk_* keys are not flagged.' }),
  P({ id: 'SECRET-LLM-API-KEY', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}\b/g, msg: 'Anthropic/OpenAI-style API key in source', safe: 'Read from env; keep .env out of VCS.' }),
  P({ id: 'SECRET-SENDGRID-KEY', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/g, msg: 'SendGrid API key in source', safe: 'n/a' }),
  P({ id: 'SECRET-NPM-TOKEN', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true,
    re: /\bnpm_[A-Za-z0-9]{36}\b/g, msg: 'npm access token in source', safe: 'n/a' }),
  P({ id: 'SECRET-PRIVATE-KEY-BLOCK', categories: ['secrets'], severity: 'FAIL', mask: 'raw',
    re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----/g,
    msg: 'private key block embedded in file', safe: 'PUBLIC KEY / CERTIFICATE blocks are not flagged.' }),
  P({ id: 'SECRET-JWT', categories: ['secrets'], severity: 'WARN', mask: 'raw', redact: true,
    re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    msg: 'JWT-looking literal (real token or test fixture - verify)', safe: 'Ambiguous by nature, so advisory only.' }),
  P({ id: 'SECRET-DB-URL-CREDENTIALS', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true, valueGroup: 1,
    re: /\b(?:mysql|mariadb|postgres(?:ql)?|mongodb(?:\+srv)?|redis|amqps?|ftp|sftp|smtp|sqlserver|https?):\/\/[^\s:@\/'"<>]+:([^\s@\/'"<>]{3,})@[^\s'"<>]+/gi,
    skip: (c) => !plausibleSecret(c.value) || /^(?:pass(?:word)?|pwd|secret|user|\*+)$/i.test(c.value),
    msg: 'credentials embedded in a connection URL', safe: 'user:password@host placeholders and ${VAR}/<...> values are ignored.' }),
  P({ id: 'SECRET-CONNSTR-PASSWORD', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true, valueGroup: 1,
    langs: ['cs', 'conf', 'json', 'html', 'java', 'php', 'py', 'js', 'sh', 'text'],
    context: /(?:Server|Data Source|Host|Database|Initial Catalog|User ?Id|Uid)\s*=/i,
    re: /\b(?:Password|Pwd)\s*=\s*([^;"'\s{}$%]{4,})(?=\s*(?:;|"|'|$))/gim,
    skip: (c) => !plausibleSecret(c.value),
    msg: 'password inside a connection string', safe: 'Only on lines that also carry Server/Database/User Id; placeholders ignored.' }),
  P({ id: 'SECRET-CREDENTIAL', categories: ['secrets'], severity: 'FAIL', mask: 'raw', redact: true, valueGroup: 4,
    langs: ['js', 'php', 'py', 'cs', 'java', 'go', 'rs', 'rb', 'c', 'sh', 'sql', 'html', 'json', 'text'],       // .env/yml/ini are SECRET-CONFIG-CREDENTIAL (WARN)
    re: /\b([\w.-]*?(?:password|passwd|pwd|passphrase|secret|api[_-]?key|apikey|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret|bearer)[\w-]*)(['"]?)\s*(?:=>|:=|=|:)\s*(['"])((?:(?!\3)[^\s\\]){6,})\3/gi,
    skip: (c) => !plausibleSecret(c.value) || NON_SECRET_KEY.test(c.match[1])
      || (/\.(?:xaml|xml|html?|twig|config)$/i.test(c.file) && /^[A-Za-z_][\w.:-]*$/.test(c.value) && !/\d/.test(c.value)),   // markup: event-handler / control names
    msg: 'credential-looking literal assigned in source', safe: 'Placeholders (changeme, your_key, ${VAR}), i18n keys, CONSTANT_NAMES, paths/URLs and masks are ignored.' }),
  P({ id: 'SECRET-CONFIG-CREDENTIAL', categories: ['secrets'], severity: 'WARN', mask: 'raw', redact: true, valueGroup: 2,
    langs: ['conf'], skipFiles: PLACEHOLDER_FILE_RE,
    re: /^[ \t]*(?:export[ \t]+)?([\w.-]*(?:password|passwd|pwd|secret|api[_-]?key|apikey|token|private[_-]?key)[\w.-]*)[ \t]*[:=][ \t]*['"]?([^\s#'"$%{<][^\s#'"]{5,})['"]?[ \t]*(?:#.*)?$/gim,
    skip: (c) => !plausibleSecret(c.value),
    msg: 'plaintext credential in config/.env (fine only if the file is git-ignored and not deployed)', safe: '*.example/*.sample/*.dist files and ${VAR} values are skipped.' }),

  // ------------------------------------------------------------------ INJECTION: commands / code
  P({ id: 'INJ-NODE-EXEC', categories: ['injection'], severity: 'WARN', langs: ['js'], requires: /child_process/,
    re: /(?:(?<![.\w$])|\b(?:child_process|childProcess|cp)\.)exec(?:Sync)?\s*\(\s*(?:`[^`]*\$\{|(["'])(?:(?!\1)[^\n\\]|\\.)*\1\s*\+|[A-Za-z_$][\w$.]*\s*\+)/g,
    skip: (c) => constOnlyTemplate(c.region),
    escalate: (c) => c.tainted(c.region),
    msg: 'exec() on an interpolated/concatenated string (FAIL if req/argv/user input) - use execFile()/spawn(args[])',
    safe: 'exec("fixed command"), templates whose ${} are all CONSTANTS, and execFile/spawn with an args array are not flagged.' }),
  P({ id: 'INJ-NODE-EXEC-VAR', categories: ['injection'], severity: 'WARN', langs: ['js'], requires: /child_process/,
    re: /(?:(?<![.\w$])|\b(?:child_process|childProcess|cp)\.)exec(?:Sync)?\s*\(\s*[A-Za-z_$][\w$.]*\s*[,)]/g,
    escalate: (c) => c.tainted(c.region),
    msg: 'exec() shell on a variable of unknown origin (FAIL if req/argv input)',
    safe: 'Constant variables are fine; prefer execFile().' }),
  P({ id: 'INJ-NODE-SHELL-TRUE', categories: ['injection'], severity: 'WARN', langs: ['js'], requires: /child_process/, mask: 'code',
    re: /\bshell\s*:\s*true\b/g, msg: 'spawn/execFile with shell:true re-enables shell injection', safe: 'OK with a fixed command and no user input.' }),
  P({ id: 'INJ-PHP-SHELL', categories: ['injection'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w$>:])(?:shell_exec|system|passthru|popen|proc_open|pcntl_exec|exec)\s*\(/g,
    skip: (c) => /\bfunction\s+$/.test(c.before) || !phpDynamic(c.args) || /escapeshell(?:arg|cmd)\s*\(/.test(c.args),
    escalate: (c) => c.tainted(c.region),
    msg: 'shell call with a variable (FAIL if request input) - escapeshellarg() or avoid shelling out',
    safe: 'Literal-only commands and arguments wrapped in escapeshellarg()/escapeshellcmd() are skipped.' }),
  P({ id: 'INJ-PY-OS-SYSTEM', categories: ['injection'], severity: 'WARN', langs: ['py'], mask: 'code',
    re: /\bos\.(?:system|popen)\s*\(/g,
    skip: (c) => !pyDynamic(c.args),
    escalate: (c) => pyBuilt(c.args) || c.tainted(c.args),
    msg: 'os.system/popen on a dynamic string (FAIL if built with f-string/+/%) - use subprocess.run([..])',
    safe: 'A pure string literal is skipped.' }),
  P({ id: 'INJ-PY-SHELL-TRUE', categories: ['injection'], severity: 'WARN', langs: ['py'], mask: 'text',
    re: /\bsubprocess\.(?:call|run|Popen|check_output|check_call)\s*\(([^\n]*?)shell\s*=\s*True/g,
    skip: (c) => !pyDynamic(c.match[1].replace(/,\s*$/, '')),
    escalate: (c) => pyBuilt(c.match[1]) || c.tainted(c.match[1]),
    msg: 'subprocess with shell=True on a dynamic command - pass an argument list with shell=False',
    safe: 'A literal command string is skipped.' }),
  P({ id: 'INJ-EVAL', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['js'], mask: 'code',
    re: /(?<![\w$.])eval\s*\(|\bnew\s+Function\s*\(/g,
    escalate: (c) => c.tainted(c.args),
    msg: 'eval()/new Function() executes strings as code (FAIL when fed request/argv input)', safe: 'Never needed for JSON - use JSON.parse.' }),
  P({ id: 'INJ-EVAL', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w$>:])eval\s*\(/g,
    skip: (c) => /\bfunction\s+$/.test(c.before),
    escalate: (c) => c.tainted(c.args),
    msg: 'eval() is arbitrary code execution (FAIL when fed request input)', safe: 'No safe use in application code.' }),
  P({ id: 'INJ-EVAL', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['py'], mask: 'code',
    re: /(?<![\w.])(?:eval|exec)\s*\(/g,
    skip: (c) => /\bdef\s+$/.test(c.before),
    escalate: (c) => c.tainted(c.args),
    msg: 'eval()/exec() on non-literal input is code execution (FAIL when fed request input)', safe: 'ast.literal_eval is the safe alternative.' }),
  P({ id: 'INJ-PHP-EXTRACT', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w$>:])extract\s*\(/g,
    skip: (c) => /\bfunction\s+$/.test(c.before),
    escalate: (c) => c.tainted(c.args),
    msg: 'extract() creates variables from array keys - namespace injection (FAIL on request arrays)', safe: 'extract($a, EXTR_SKIP) on trusted data is still discouraged.' }),
  P({ id: 'INJ-PHP-INCLUDE-USER', categories: ['injection'], severity: 'FAIL', langs: ['php'], mask: 'code',
    re: /\b(?:include|require)(?:_once)?\b[^;\n]*\$_(?:GET|POST|REQUEST|COOKIE)\b/g,
    skip: (c) => /\b(?:basename|intval|in_array)\s*\(/.test(c.match[0]),
    msg: 'include/require built from request input (LFI/RFI)', safe: 'basename()/in_array() whitelisting is skipped.' }),
  P({ id: 'XSS-PHP-ECHO-INPUT', categories: ['injection'], severity: 'FAIL', langs: ['php'], mask: 'text',
    re: /(?:\becho\b|\bprint\b|<\?=)[^;\n]*\$_(?:GET|POST|REQUEST|COOKIE)\b/g,
    skip: (c) => {
      const stmt = c.region.split(';')[0];                                           // the echo statement, not the rest of the line
      if (/htmlspecialchars|htmlentities|intval|\((?:int|float|bool)\)|filter_var|filter_input|esc_html|esc_attr|strip_tags|json_encode|number_format|urlencode/.test(stmt)) return true;
      return !/\$_(?:GET|POST|REQUEST|COOKIE)\b/.test(stmt.replace(/\b(?:isset|empty|array_key_exists|count|in_array)\s*\((?:[^()]|\([^()]*\))*\)/g, ''));
    },
    msg: 'request input echoed without htmlspecialchars() (reflected XSS)', safe: 'isset()/empty() checks and escaped/cast values are skipped.' }),
  P({ id: 'JS-DANGEROUS-INNERHTML', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['js'], mask: 'code',
    re: /dangerouslySetInnerHTML/g, msg: 'dangerouslySetInnerHTML with unsanitised content is an XSS vector', safe: 'Fine with DOMPurify-sanitised input.' }),

  // ------------------------------------------------------------------ INJECTION: SQL built from strings
  P({ id: 'SQL-CONCAT', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['php'],
    re: [rx(String.raw`(["'])${SQL_HEAD}${BODY}\1\s*\.\s*(?!["'])\S`, 'gi'), rx(String.raw`(["'])${SQL_TAIL}${BODY}\1\s*\.\s*\$`, 'gi'),
      rx(String.raw`"${SQL_HEAD}[^"\n]*?(?:\$[A-Za-z_]|\{\$)[^"\n]*"`, 'gi')],
    skip: (c) => /\bprepare\s*\(\s*["'][^"']*\?/.test(c.lineText) && !/\.\s*\$/.test(c.lineText) && !/\{?\$[A-Za-z_]/.test(c.match[0]),
    escalate: (c) => c.tainted(c.region),
    msg: 'SQL built by concatenation/interpolation (FAIL if request input) - use PDO prepare()',
    safe: 'Placeholders (?, :name) with bound params; int-cast / escaped values keep it at WARN.' }),
  P({ id: 'SQL-CONCAT', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['js'],
    re: [rx(String.raw`\`${SQL_HEAD}[^\`]*?\$\{`, 'gi'), rx(String.raw`(["'])${SQL_HEAD}${BODY}\1\s*\+\s*(?!["'\`])\S`, 'gi')],
    escalate: (c) => c.tainted(c.region),
    msg: 'SQL built with ${}/+ (FAIL if req input) - use parameterised queries',
    safe: 'Tagged-template query builders (sql`...`) escape values; they still match, review once.' }),
  P({ id: 'SQL-CONCAT', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['py'],
    re: [rx(String.raw`\b[fF](["'])${SQL_HEAD}${BODY}\{`, 'gi'), rx(String.raw`(["'])${SQL_HEAD}${BODY}\1\s*(?:%\s*[(\w]|\+\s*(?!["'])\S|\.format\s*\()`, 'gi')],
    escalate: (c) => c.tainted(c.region),
    msg: 'SQL built with f-string/%/+ (FAIL if request input) - pass params to execute()',
    safe: 'cursor.execute("... %s", (x,)) keeps params outside the string and is not flagged.' }),
  P({ id: 'SQL-CONCAT', categories: ['forbidden', 'injection'], severity: 'WARN', langs: ['cs'],
    re: [rx(String.raw`\$@?"${SQL_HEAD}[^"\n]*?\{`, 'gi'), rx(String.raw`@?"${SQL_HEAD}[^"\n]*?"\s*\+\s*(?!")\S`, 'gi')],
    skip: (c) => /FromSqlInterpolated|ExecuteSqlInterpolated/.test(c.lineText),
    escalate: (c) => c.tainted(c.region),
    msg: 'SQL built by interpolation/+ (FAIL if UI/request input) - use SqlParameter / FromSql params',
    safe: 'FromSqlInterpolated/ExecuteSqlInterpolated parameterise automatically and are skipped.' }),
  P({ id: 'SQL-SELECT-STAR', categories: ['forbidden'], severity: 'WARN', langs: ['php', 'js', 'py', 'cs', 'java', 'go', 'rb'],
    re: /["'`]\s*SELECT\s+\*\s+FROM\b/gi, msg: 'SELECT * in a query string - list the needed columns', safe: 'COUNT(*) and EXISTS(SELECT * ...) are not matched.' }),

  // ------------------------------------------------------------------ FORBIDDEN: project conventions
  P({ id: 'URL-DIRTY-QUERY', categories: ['forbidden'], severity: 'WARN', langs: ['php', 'html', 'js'], valueGroup: 2,
    re: /(?:\b(?:href|action|formaction|data-(?:url|href|action))\s*=\s*|\b(?:location(?:\.href)?|window\.open|header|redirect|fetch|url|axios\.\w+|\$\.(?:get|post|ajax))\s*[=(:]\s*\(?\s*)(["'`])([^"'`\n]*[?&](?:action|act|do|cmd|task|op)=[^"'`\n]*)\1/gi,
    escalate: (c) => !/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(c.value),
    msg: 'dirty ?action= URL - use a clean REST route (WARN only for absolute third-party URLs)',
    safe: 'Absolute third-party API URLs only WARN; pagination (?page=) is not matched.' }),
  P({ id: 'PY-BARE-EXCEPT', categories: ['forbidden'], severity: 'WARN', langs: ['py'], mask: 'code',
    re: /\bexcept\s*:/g, msg: 'bare "except:" also catches SystemExit/KeyboardInterrupt - catch a specific type', safe: 'except Exception: is not flagged.' }),
  P({ id: 'PY-MUTABLE-DEFAULT', categories: ['forbidden'], severity: 'WARN', langs: ['py'], mask: 'code',
    re: /\bdef\s+\w+\s*\([^)]*=\s*(?:\[\]|\{\}|set\(\)|list\(\)|dict\(\))/g, msg: 'mutable default argument - use None and initialise inside', safe: '= None / = () / = "" are fine.' }),
  P({ id: 'PHP-ERROR-SUPPRESS', categories: ['forbidden'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w@])@[a-zA-Z_]\w*\s*\(/g, msg: 'error-suppression "@" hides the real failure - use try/catch', safe: 'n/a' }),
  P({ id: 'PHP-STRTOUPPER-TR', categories: ['forbidden'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w$>:])strto(?:upper|lower)\s*\(/g, msg: 'strtoupper()/strtolower() corrupt Turkish i/I/İ/ı - use mb_convert_case', safe: 'mb_strtoupper/mb_convert_case are not flagged.' }),
  P({ id: 'JS-LOOSE-EQ', categories: ['forbidden'], severity: 'WARN', langs: ['js'], mask: 'code',
    re: /(?<![=!<>])==(?!=)|(?<!!)!=(?!=)/g,
    skip: (c) => /^\s*(?:null|undefined)\b/.test(c.args) || /\b(?:null|undefined)\s*$/.test(c.before),
    msg: 'loose equality (==, !=) - use === / !== unless coercion is intended', safe: 'x == null / x != null (null-or-undefined idiom) is skipped.' }),
  P({ id: 'CS-ASYNC-VOID', categories: ['forbidden'], severity: 'WARN', langs: ['cs'], mask: 'code',
    re: /\basync\s+void\b/g,
    skip: (c) => /\boverride\b/.test(c.lineText) || /\(\s*(?:System\.)?[Oo]bject\??\s+\w+\s*,\s*[\w.<>?\[\]]+\s+\w+\s*\)/.test(c.lineText),
    msg: 'async void swallows exceptions - return Task (only event handlers may be async void)', safe: 'Handlers (object sender, X e) and framework overrides are skipped.' }),
  P({ id: 'CS-TASK-RESULT', categories: ['forbidden'], severity: 'WARN', langs: ['cs'], mask: 'code',
    re: /(?:\)|\b\w*[Tt]ask\w*)\s*\.Result\b(?!\s*(?:=[^=]|\())/g, msg: '.Result on a Task can deadlock under a SynchronizationContext - await instead',
    safe: 'Only call().Result and *Task*.Result are matched; plain properties named Result (dialog.Result, x => x.Result) and assignments are not.' }),
  P({ id: 'CS-TASK-WAIT', categories: ['forbidden'], severity: 'WARN', langs: ['cs'], mask: 'code',
    re: /\.Wait\s*\(\s*\)/g, msg: '.Wait() on a Task can deadlock under a SynchronizationContext - await instead', safe: 'n/a' }),
  P({ id: 'RS-UNWRAP', categories: ['forbidden'], severity: 'WARN', langs: ['rs'], mask: 'code', skipFiles: /(?:^|[\\/])tests?[\\/]|_test\.rs$/,
    re: /\.unwrap\s*\(\s*\)/g, msg: '.unwrap() panics on Err/None - handle the Result/Option in fallible paths', safe: 'Test files are skipped.' }),
  P({ id: 'RS-EXPECT', categories: ['forbidden'], severity: 'WARN', langs: ['rs'], mask: 'code', skipFiles: /(?:^|[\\/])tests?[\\/]|_test\.rs$/,
    re: /\.expect\s*\(/g, msg: '.expect() panics - reserve for programmer-guaranteed invariants', safe: 'Test files are skipped.' }),
  P({ id: 'SQL-SELECT-STAR', categories: ['forbidden'], severity: 'WARN', langs: ['sql'], mask: 'code',
    re: /\bselect\s+\*/gi, msg: 'SELECT * couples to the full column set - list needed columns', safe: 'COUNT(*) is not matched.' }),
  P({ id: 'SQL-NULL-COMPARE', categories: ['forbidden'], severity: 'WARN', langs: ['sql'], mask: 'code',
    re: /(?<!default\s)(?:=|<>|!=)\s*null\b/gi,
    skip: (c) => (/\bSET\b/i.test(c.before) && !/\bWHERE\b/i.test(c.before)) || (/^\s*[\w`".\[\]]+\s*$/.test(c.before) && /^\s*,?\s*$/.test(c.after)),
    msg: 'NULL compared with =/<>/!= never matches - use IS [NOT] NULL', safe: 'UPDATE ... SET col = NULL and DEFAULT NULL are skipped.' }),

  // ------------------------------------------------------------------ CRYPTO
  P({ id: 'CRYPTO-WEAK-HASH', categories: ['crypto'], severity: 'WARN', langs: ['py'], mask: 'code',
    re: /\bhashlib\.(?:md5|sha1)\s*\(/g, skip: (c) => /usedforsecurity\s*=\s*False/.test(c.lineText),
    escalate: (c) => PASSWORD_CTX.test(c.lineText),
    msg: 'MD5/SHA-1 broken for security (FAIL on a password line) - use scrypt/argon2/bcrypt', safe: 'Fine for non-security checksums; usedforsecurity=False is skipped.' }),
  P({ id: 'CRYPTO-WEAK-HASH', categories: ['crypto'], severity: 'WARN', langs: ['js'], mask: 'code',
    re: /(?<![\w$.])md5\s*\(/g, escalate: (c) => PASSWORD_CTX.test(c.lineText),
    msg: 'md5() broken for security (FAIL on a password line) - use scrypt/argon2/bcrypt', safe: 'Fine for cache keys / ETags.' }),
  P({ id: 'CRYPTO-WEAK-HASH', categories: ['crypto'], severity: 'WARN', langs: ['js'], mask: 'text',
    re: /\bcreateHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)/g,
    escalate: (c) => PASSWORD_CTX.test(c.lineText),
    msg: 'MD5/SHA-1 broken for security (FAIL on a password line) - use scrypt/argon2/bcrypt', safe: 'Fine for cache keys / ETags.' }),
  P({ id: 'CRYPTO-WEAK-HASH', categories: ['crypto'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w$>:])(?:md5|sha1|crypt)\s*\(/g, skip: (c) => /\bfunction\s+$/.test(c.before),
    escalate: (c) => PASSWORD_CTX.test(c.lineText),
    msg: 'md5()/sha1()/crypt() broken for passwords (FAIL on a password line) - use password_hash()', safe: 'Fine for non-security checksums.' }),
  P({ id: 'CRYPTO-WEAK-HASH', categories: ['crypto'], severity: 'WARN', langs: ['cs'], mask: 'code',
    re: /\b(?:MD5|SHA1)\.(?:Create|HashData)\s*\(|\b(?:MD5|SHA1)(?:CryptoServiceProvider|Managed|Cng)\b|HashAlgorithm\.Create\s*\(\s*"(?:MD5|SHA1)"/g,
    escalate: (c) => PASSWORD_CTX.test(c.lineText),
    msg: 'MD5/SHA-1 broken for security (FAIL on a password line) - use PBKDF2/Argon2/bcrypt', safe: 'Fine for file checksums.' }),
  P({ id: 'CRYPTO-WEAK-HASH', categories: ['crypto'], severity: 'WARN', langs: ['java'], mask: 'text',
    re: /MessageDigest\.getInstance\s*\(\s*"(?:MD5|SHA-?1)"/g, escalate: (c) => PASSWORD_CTX.test(c.lineText),
    msg: 'MD5/SHA-1 broken for security (FAIL on a password line)', safe: 'Fine for checksums.' }),
  P({ id: 'CRYPTO-LEGACY-CIPHER', categories: ['crypto'], severity: 'WARN', langs: ['php', 'js', 'cs', 'java', 'py'], mask: 'code',
    re: /\b(?:CipherMode\.ECB|DESCryptoServiceProvider|TripleDESCryptoServiceProvider|RC2CryptoServiceProvider|AES\.MODE_ECB|mcrypt_\w+|createCipher|createDecipher)\b/g,
    msg: 'ECB / DES / RC2 / mcrypt / createCipher - use AES-GCM with a random IV', safe: 'n/a' }),
  P({ id: 'CRYPTO-LEGACY-CIPHER', categories: ['crypto'], severity: 'WARN', langs: ['php', 'js', 'cs', 'java', 'py'], mask: 'text',
    re: /['"][a-z0-9-]*-ecb['"]|AES\/ECB/gi,
    msg: 'ECB / DES / RC2 / mcrypt / createCipher - use AES-GCM with a random IV', safe: 'n/a' }),
  P({ id: 'CRYPTO-TLS-VERIFY-OFF', categories: ['crypto'], severity: 'WARN', langs: ['php', 'js', 'py', 'cs', 'go', 'java'], mask: 'text',
    re: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED['"]?\s*[\]=:]\s*['"]?0|CURLOPT_SSL_VERIFY(?:PEER|HOST)\s*,\s*(?:false|0)\b|\bverify\s*=\s*False\b|InsecureSkipVerify\s*:\s*true|DangerousAcceptAnyServerCertificateValidator|ServerCertificate(?:Custom)?ValidationCallback\s*\+?=\s*[^;\n]*=>\s*true/g,
    msg: 'TLS certificate verification disabled', safe: 'Acceptable only against a local dev server.' }),
  P({ id: 'CRYPTO-WEAK-RANDOM', categories: ['crypto'], severity: 'WARN', langs: ['php', 'js', 'py', 'cs'], mask: 'code', context: SECURITY_CTX,
    re: /\bMath\.random\s*\(|(?<![\w$>:])(?:mt_rand|rand|uniqid|lcg_value)\s*\(|\brandom\.(?:random|randint|choice|randrange)\s*\(|\bnew\s+Random\s*\(/g,
    msg: 'non-crypto RNG on a token/password line - use a CSPRNG (randomBytes/random_bytes/secrets)', safe: 'Only lines that mention token/secret/password/nonce/salt/csrf/session are flagged.' }),

  // ------------------------------------------------------------------ DESERIALIZATION
  P({ id: 'DESER-PHP-UNSERIALIZE', categories: ['forbidden', 'deserialization'], severity: 'WARN', langs: ['php'], mask: 'code',
    re: /(?<![\w$>:])unserialize\s*\(/g,
    skip: (c) => /\bfunction\s+$/.test(c.before) || /allowed_classes['"]?\s*=>\s*false/.test(c.args),
    escalate: (c) => c.tainted(c.args) || /base64_decode\s*\(\s*\$/.test(c.args),
    msg: 'unserialize() is object injection (FAIL on request input) - use json_decode', safe: "['allowed_classes' => false] is skipped." }),
  P({ id: 'DESER-PY-PICKLE', categories: ['deserialization'], severity: 'FAIL', langs: ['py'], mask: 'code',
    re: /\b(?:c?[Pp]ickle|_pickle|dill|cloudpickle)\.(?:loads?|Unpickler)\s*\(/g,
    msg: 'pickle deserialisation can execute arbitrary code - use json for data crossing a trust boundary', safe: 'No safe use on untrusted bytes.' }),
  P({ id: 'DESER-PY-YAML-LOAD', categories: ['deserialization'], severity: 'FAIL', langs: ['py'], mask: 'text',
    re: /\byaml\.(?:load|load_all)\s*\(/g, skip: (c) => /(?:Safe|CSafe|Base)Loader/.test(c.args),
    msg: 'yaml.load() without SafeLoader can execute arbitrary code - use yaml.safe_load()', safe: 'Loader=yaml.SafeLoader / safe_load are skipped.' }),
  P({ id: 'DESER-NODE-SERIALIZE', categories: ['deserialization'], severity: 'FAIL', langs: ['js'], mask: 'text',
    re: /require\(\s*['"]node-serialize['"]\s*\)|from\s+['"]node-serialize['"]/g,
    msg: 'node-serialize is a known RCE vector on untrusted input', safe: 'n/a' }),
  P({ id: 'DESER-DOTNET-FORMATTER', categories: ['deserialization'], severity: 'FAIL', langs: ['cs'], mask: 'code',
    re: /\b(?:BinaryFormatter|NetDataContractSerializer|SoapFormatter|LosFormatter|ObjectStateFormatter)\b|\bTypeNameHandling\s*=\s*TypeNameHandling\.(?:All|Auto|Objects|Arrays)\b/g,
    msg: 'unsafe .NET deserialiser / TypeNameHandling - use System.Text.Json', safe: 'TypeNameHandling.None is not matched.' }),
  P({ id: 'DESER-JAVA-OBJECTSTREAM', categories: ['deserialization'], severity: 'WARN', langs: ['java'], mask: 'code',
    re: /\bnew\s+ObjectInputStream\s*\(/g, msg: 'ObjectInputStream.readObject on untrusted bytes is RCE - add an ObjectInputFilter or use JSON', safe: 'Fine for fully trusted local files.' })
];

/** Patterns for one language and a category selection (array of category names, default all). */
function patternsFor(lang, only) {
  const cats = new Set(only && only.length ? only : CATEGORIES);
  return PATTERNS.filter((p) => p.categories.some((c) => cats.has(c)) && (p.langs.includes('*') || p.langs.includes(lang)));
}

module.exports = { CATEGORIES, PATTERNS, LANG_BY_EXT, PLACEHOLDER_FILE_RE, TAINT_SOURCES, PHP_SAFE_WRAPPERS, isObviouslyFake, patternsFor };

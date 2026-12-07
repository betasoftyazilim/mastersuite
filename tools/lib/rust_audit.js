'use strict';

/**
 * Rust house-rule audit (heuristic, regex based, no compiler needed). Plugs into tools/audit.js (`--only=rust`)
 * and is used directly by tools/rust.js. Audit shape: { id, test(file), run(file, text, add) } where
 * add(severity, rule, line, message). FAIL = definite defect, WARN = likely, INFO = hint.
 * Comments and string literals are blanked first so they cannot trigger findings (line numbers preserved).
 * `#[cfg(test)] mod tests` blocks, `tests/`, `benches/` and `examples/` are exempt from panic-style rules.
 */

const path = require('path');

function blankRust(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  const keepNl = (s) => s.replace(/[^\n]/g, ' ');
  while (i < n) {
    const c = text[i];
    const two = text.substr(i, 2);
    if (two === '//') { // line comment (keep `// SAFETY:` markers detectable via the raw text, not here)
      const e = text.indexOf('\n', i);
      const end = e === -1 ? n : e;
      out += ' '.repeat(end - i); i = end; continue;
    }
    if (two === '/*') { // block comment, nested
      let depth = 1; let j = i + 2;
      while (j < n && depth > 0) {
        if (text.startsWith('/*', j)) { depth++; j += 2; } else if (text.startsWith('*/', j)) { depth--; j += 2; } else j++;
      }
      out += keepNl(text.slice(i, j)); i = j; continue;
    }
    if (c === 'r' && /^r#*"/.test(text.slice(i, i + 12)) && !/[A-Za-z0-9_]/.test(text[i - 1] || ' ')) { // raw string
      const m = /^r(#*)"/.exec(text.slice(i, i + 12));
      const close = '"' + m[1];
      const e = text.indexOf(close, i + m[0].length);
      const end = e === -1 ? n : e + close.length;
      out += keepNl(text.slice(i, end)).replace(/[^\n]/g, ' '); i = end; continue;
    }
    if (c === '"') { // normal string
      let j = i + 1;
      while (j < n) { if (text[j] === '\\') { j += 2; continue; } if (text[j] === '"') break; j++; }
      const end = Math.min(j + 1, n);
      out += keepNl(text.slice(i, end)).replace(/[^\n]/g, ' '); i = end; continue;
    }
    if (c === "'") { // char literal (lifetimes like 'a are left alone)
      const m = /^'(\\.[^']*|[^\\'])'/.exec(text.slice(i, i + 12));
      if (m) { out += ' '.repeat(m[0].length); i += m[0].length; continue; }
    }
    out += c; i++;
  }
  return out;
}

const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;
function rxAll(rx, text) { const out = []; let m; const r = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g'); while ((m = r.exec(text))) { out.push(m); if (m.index === r.lastIndex) r.lastIndex++; } return out; }

/** Returns [startIdx, endIdx) ranges of `#[cfg(test)]` modules and `#[test]` fns (brace matched on blanked text). */
function testRanges(t) {
  const ranges = [];
  for (const m of rxAll(/#\[(?:cfg\(test\)|test|tokio::test(?:\([^)]*\))?|rstest)\]/g, t)) {
    const open = t.indexOf('{', m.index);
    if (open === -1) continue;
    let depth = 0; let j = open;
    for (; j < t.length; j++) { if (t[j] === '{') depth++; else if (t[j] === '}') { depth--; if (depth === 0) break; } }
    ranges.push([m.index, j + 1]);
  }
  return ranges;
}
const inRanges = (ranges, idx) => ranges.some(([a, b]) => idx >= a && idx < b);

/** Byte ranges of `async fn` bodies (brace matched). */
function asyncFnRanges(t) {
  const ranges = [];
  for (const m of rxAll(/\basync\s+(?:move\s+)?(?:unsafe\s+)?fn\s+\w+[^{;]*\{/g, t)) {
    const open = m.index + m[0].length - 1;
    let depth = 0; let j = open;
    for (; j < t.length; j++) { if (t[j] === '{') depth++; else if (t[j] === '}') { depth--; if (depth === 0) break; } }
    ranges.push([open, j + 1]);
  }
  return ranges;
}

const rust = {
  id: 'rust',
  test: (f) => /\.rs$/i.test(f),
  run(file, raw, add) {
    const isTestFile = /(^|[\\/])(tests|benches|examples)[\\/]/i.test(file) || /(^|[\\/])build\.rs$/i.test(file);
    const t = blankRust(raw);
    const tr = testRanges(t);
    const exempt = (idx) => isTestFile || inRanges(tr, idx);
    const lines = raw.split('\n');

    // ---- panic discipline
    for (const m of rxAll(/\.\s*(unwrap|expect)\s*\(/g, t)) {
      if (exempt(m.index)) continue;
      const ln = lineOf(t, m.index);
      const isLock = /\.(lock|read|write)\s*\(\s*\)\s*$/.test(t.slice(Math.max(0, m.index - 30), m.index));
      if (m[1] === 'unwrap') add(isLock ? 'WARN' : 'WARN', isLock ? 'rust.lock-unwrap' : 'rust.unwrap', ln, isLock ? 'lock().unwrap() panics on a poisoned mutex; handle PoisonError or use parking_lot' : 'unwrap() on a fallible path; return Result or expect("why this cannot fail")');
      else if (!/\bexpect\s*\(\s*\)/.test(t.slice(m.index, m.index + 14))) { const msg = raw.slice(m.index, m.index + 80); if (!/expect\s*\(\s*"[^"]{8,}"/.test(msg)) add('INFO', 'rust.expect-msg', ln, 'expect() message should say why the value is guaranteed (>= 8 chars)'); }
    }
    for (const m of rxAll(/\b(panic|todo|unimplemented|unreachable)\s*!\s*\(/g, t)) {
      if (exempt(m.index)) continue;
      add(m[1] === 'todo' || m[1] === 'unimplemented' ? 'FAIL' : 'WARN', `rust.${m[1]}`, lineOf(t, m.index), `${m[1]}!() in non-test code${m[1] === 'todo' || m[1] === 'unimplemented' ? ' (unfinished work shipped)' : '; prefer returning an error unless this is a proven invariant'}`);
    }

    // ---- unsafe discipline
    for (const m of rxAll(/\bunsafe\s*(\{|fn\b|impl\b|trait\b)/g, t)) {
      const ln = lineOf(t, m.index);
      const prev = lines.slice(Math.max(0, ln - 4), ln - 1).join('\n') + '\n' + (lines[ln - 1] || '').slice(0, m.index - t.lastIndexOf('\n', m.index - 1) - 1);
      if (m[1] === '{' && !/SAFETY\s*:/i.test(prev) && !/SAFETY\s*:/i.test((lines[ln - 1] || ''))) add('FAIL', 'rust.unsafe-no-safety', ln, 'unsafe block without a `// SAFETY:` comment naming the invariant');
      if (m[1].startsWith('fn') && !/#\s*Safety/i.test(lines.slice(Math.max(0, ln - 25), ln).join('\n'))) add('WARN', 'rust.unsafe-fn-doc', ln, 'unsafe fn needs a `# Safety` doc section');
      if (m[1].startsWith('impl') && /\b(Send|Sync)\b/.test(t.slice(m.index, m.index + 60)) && !/SAFETY\s*:/i.test(prev)) add('FAIL', 'rust.unsafe-send-sync', ln, '`unsafe impl Send/Sync` needs a written proof (`// SAFETY:`)');
    }
    for (const m of rxAll(/\bmem\s*::\s*(transmute|forget|zeroed|uninitialized)\b|\bstatic\s+mut\b|\bBox\s*::\s*leak\b/g, t)) add('WARN', 'rust.dangerous-api', lineOf(t, m.index), `${m[0].replace(/\s+/g, '')}: needs a documented invariant or a safe alternative (OnceLock, atomics, MaybeUninit)`);

    // ---- numeric casts
    for (const m of rxAll(/\bas\s+(u8|u16|u32|i8|i16|i32|usize|isize|f32)\b/g, t)) {
      if (exempt(m.index)) continue;
      const before = t.slice(Math.max(0, m.index - 40), m.index);
      if (/\b(len|count|capacity)\s*\(\s*\)\s*$/.test(before) && m[1] !== 'u8' && m[1] !== 'u16' && m[1] !== 'i8' && m[1] !== 'i16' && m[1] !== 'f32') continue;
      add('INFO', 'rust.lossy-cast', lineOf(t, m.index), `"as ${m[1]}" can truncate/wrap silently; use try_from / checked_* / saturating_*`);
    }

    // ---- async hazards
    const afr = asyncFnRanges(t);
    const inAsync = (idx) => inRanges(afr, idx);
    for (const m of rxAll(/\bstd\s*::\s*thread\s*::\s*sleep\b|\bthread\s*::\s*sleep\s*\(|\bstd\s*::\s*fs\s*::|\bstd\s*::\s*net\s*::\s*(TcpStream|TcpListener|UdpSocket)\b|\.\s*blocking_(lock|send|recv)\s*\(/g, t)) {
      if (inAsync(m.index) && !exempt(m.index)) add('FAIL', 'rust.blocking-in-async', lineOf(t, m.index), `${m[0].replace(/\s+/g, '')} blocks the executor thread inside async fn; use tokio equivalents or spawn_blocking`);
    }
    for (const m of rxAll(/\blet\s+(mut\s+)?(\w+)\s*=\s*[^;]*?\.\s*(lock|read|write)\s*\(\s*\)\s*(\.\s*(unwrap|expect)\s*\([^)]*\)|\?)?\s*;/g, t)) {
      if (!inAsync(m.index) || exempt(m.index)) continue;
      const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 1500);
      const guard = m[2];
      const scopeEnd = (() => { let d = 0; for (let k = 0; k < rest.length; k++) { if (rest[k] === '{') d++; else if (rest[k] === '}') { if (d === 0) return k; d--; } } return rest.length; })();
      const body = rest.slice(0, scopeEnd);
      const aw = body.search(/\.\s*await\b/);
      if (aw !== -1 && !new RegExp('\\bdrop\\s*\\(\\s*' + guard + '\\s*\\)').test(body.slice(0, aw)) && !/tokio\s*::\s*sync/.test(t.slice(0, m.index).split('\n').filter((l) => /^\s*use\s/.test(l)).join('\n'))) {
        add('FAIL', 'rust.lock-across-await', lineOf(t, m.index), `guard "${guard}" (std/parking_lot lock) is still alive at a later .await in the same scope; scope it in a block or drop() before awaiting`);
      }
    }
    for (const m of rxAll(/\btokio\s*::\s*spawn\s*\(/g, t)) {
      if (exempt(m.index)) continue;
      const stmtStart = t.lastIndexOf(';', m.index) + 1;
      const head = t.slice(stmtStart, m.index);
      if (!/(let\s|=|\.push\(|\.insert\(|\.spawn\()/.test(head) && /^\s*$/.test(head.replace(/\n/g, ' '))) add('INFO', 'rust.detached-spawn', lineOf(t, m.index), 'tokio::spawn handle dropped: task has no owner/shutdown path; keep the JoinHandle (JoinSet) or document why detached is safe');
    }
    for (const m of rxAll(/\b(?:tokio\s*::\s*sync\s*::\s*mpsc\s*::\s*)?unbounded_channel\s*[(:<]|\bmpsc\s*::\s*unbounded\b|\bcrossbeam[\w:]*::\s*unbounded\b/g, t)) add('WARN', 'rust.unbounded-channel', lineOf(t, m.index), 'unbounded channel can exhaust memory under load; use a bounded channel and decide the backpressure policy');

    // ---- error handling
    for (const m of rxAll(/\blet\s+_\s*=\s*[^;]*?(\)|\.await)\s*;/g, t)) {
      if (exempt(m.index)) continue;
      const stmt = t.slice(m.index, m.index + m[0].length);
      if (/\.(send|write|write_all|flush|shutdown|remove_file|create_dir|create_dir_all|rename|copy|set_permissions|try_send|persist|sync_all|kill)\s*\(/.test(stmt)) add('WARN', 'rust.ignored-result', lineOf(t, m.index), '`let _ =` discards a Result from an IO/channel call; log or propagate the error');
    }
    for (const m of rxAll(/\bErr\s*\(\s*_\s*\)\s*=>\s*(\{\s*\}|\(\s*\)|continue\b)/g, t)) { if (!exempt(m.index)) add('WARN', 'rust.swallowed-err', lineOf(t, m.index), 'Err(_) arm ignores the error; log with context or propagate'); }
    for (const m of rxAll(/\.\s*ok\s*\(\s*\)\s*;/g, t)) { if (!exempt(m.index)) add('INFO', 'rust.ok-discard', lineOf(t, m.index), '.ok(); throws the error away; log it if failure matters'); }
    for (const m of rxAll(/->\s*Result\s*<[^>]*,\s*String\s*>|->\s*Result\s*<[^>]*,\s*&['\w]*\s*str\s*>/g, t)) add('WARN', 'rust.stringly-error', lineOf(t, m.index), 'Result<_, String> loses structure; use a thiserror enum (lib) or anyhow (app)');
    for (const m of rxAll(/pub\s+(?:async\s+)?fn\s+\w+[^{;]*->\s*Result\s*<[^{;]*Box\s*<\s*dyn\s+(?:std::error::)?Error/g, t)) add('INFO', 'rust.box-dyn-error-pub', lineOf(t, m.index), 'Box<dyn Error> in a public signature hides the error type; define an error enum');

    // ---- lints / hygiene
    for (const m of rxAll(/#!?\[\s*allow\s*\(([^)]*)\)\s*\]/g, raw)) {
      const ln = lineOf(raw, m.index);
      const hasReason = /reason\s*=/.test(m[0]) || /\/\/.*\S/.test(lines[ln - 1] || '') || /\/\/.*\S/.test(lines[ln - 2] || '');
      const crateWide = m[0].startsWith('#!');
      if (crateWide && /warnings|clippy::all|unused|dead_code|clippy::pedantic/.test(m[1])) add('FAIL', 'rust.allow-crate-wide', ln, `crate-wide #![allow(${m[1].trim()})] hides real defects`);
      else if (!hasReason) add('INFO', 'rust.allow-no-reason', ln, `#[allow(${m[1].trim()})] without a reason; add reason = "..." or a comment`);
    }
    if (!isTestFile) for (const m of rxAll(/\b(println|eprintln|dbg|print|eprint)\s*!\s*\(/g, t)) {
      if (exempt(m.index)) continue;
      if (/(^|[\\/])(main|bin[\\/][^\\/]+)\.rs$/i.test(file.replace(/\\/g, '/'))) continue; // CLI entry points may print
      add(m[1] === 'dbg' ? 'FAIL' : 'INFO', `rust.${m[1]}`, lineOf(t, m.index), m[1] === 'dbg' ? 'dbg!() left in code' : `${m[1]}!() in library/server code; use tracing`);
    }
    for (const m of rxAll(/\.\s*(to_uppercase|to_lowercase)\s*\(\s*\)/g, t)) { if (!exempt(m.index)) add('INFO', 'rust.turkish-case', lineOf(t, m.index), `${m[1]}() corrupts Turkish i/İ/ı/I; map explicitly or use a locale-aware crate for user-facing text (ignore for ASCII protocol tokens)`); }
    for (const m of rxAll(/\b(password|passwd|secret|api_?key|token)\w*\s*:\s*(String|&str)\b/gi, t)) { const ln = lineOf(t, m.index); const ctx = lines.slice(Math.max(0, ln - 6), ln).join('\n'); if (/derive\([^)]*Debug/.test(ctx)) add('WARN', 'rust.secret-debug', ln, `field "${m[1]}" holds a secret in a struct that derives Debug; wrap in a redacting type (secrecy::SecretString) or impl Debug manually`); }
    for (const m of rxAll(/(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|secret|api_?key|token)\s*[:=]\s*"[^"\s]{8,}")/gi, raw)) { if (!inRanges(tr, m.index) && !isTestFile) add('FAIL', 'rust.hardcoded-secret', lineOf(raw, m.index), 'hardcoded secret-looking literal; move to env/config'); }
    for (const m of rxAll(/\bimpl\b[^{]*\bDrop\s+for\b[^{]*\{[^}]*\b(panic!|unwrap\(|expect\(|\.await)/g, t)) add('WARN', 'rust.drop-panics', lineOf(t, m.index), 'Drop must not panic or block; Drop cannot be async');
    for (const m of rxAll(/\bRc\s*<\s*RefCell\s*<|\bArc\s*<\s*RefCell\s*</g, t)) add(m[0].startsWith('Arc') ? 'FAIL' : 'INFO', m[0].startsWith('Arc') ? 'rust.arc-refcell' : 'rust.rc-refcell', lineOf(t, m.index), m[0].startsWith('Arc') ? 'Arc<RefCell<_>> is not Sync; use Arc<Mutex<_>>/RwLock' : 'Rc<RefCell<_>> graph: consider an arena + indices; keep borrow scopes tiny');
    for (const m of rxAll(/\bthread\s*::\s*sleep\s*\(|tokio\s*::\s*time\s*::\s*sleep\s*\(/g, t)) { if (inRanges(tr, m.index) && !/pause\s*\(/.test(raw)) add('INFO', 'rust.sleep-in-test', lineOf(t, m.index), 'sleep in a test makes it timing-dependent/flaky under load; await a condition or use tokio::time::pause()'); }

    // ---- crate-level checks on lib.rs / main.rs
    if (/(^|[\\/])(lib|main)\.rs$/i.test(file) && !/#!\[(forbid|deny)\s*\(\s*unsafe_code\s*\)\]/.test(raw) && !/\bunsafe\b/.test(t) && raw.length > 200) add('INFO', 'rust.forbid-unsafe', 1, 'crate has no unsafe: add #![forbid(unsafe_code)] (or [lints.rust] unsafe_code = "forbid") to keep it that way');
  }
};

/** Cargo.toml checks (called by tools/rust.js, not by audit.js file walking). */
function cargoTomlFindings(text) {
  const out = [];
  const add = (sev, rule, msg) => out.push({ sev, rule, msg });
  const isWorkspaceRoot = /^\s*\[workspace\]/m.test(text);
  const isPackage = /^\s*\[package\]/m.test(text);
  if (isPackage && !/^\s*edition\s*=\s*"(2021|2024)"/m.test(text) && !/edition\.workspace\s*=\s*true/.test(text)) add('WARN', 'cargo.edition', 'edition is missing or older than 2021');
  if (isPackage && !/^\s*rust-version\s*=|rust-version\.workspace/m.test(text)) add('INFO', 'cargo.msrv', 'rust-version (MSRV) is not set');
  if (/^\s*[\w-]+\s*=\s*"\*"/m.test(text) || /version\s*=\s*"\*"/.test(text)) add('FAIL', 'cargo.wildcard', 'wildcard dependency version "*"');
  for (const m of rxAll(/^\s*[\w-]+\s*=\s*\{[^}]*\bgit\s*=\s*"[^"]+"[^}]*\}/gm, text)) if (!/\b(rev|tag)\s*=/.test(m[0])) add('WARN', 'cargo.git-unpinned', `git dependency without rev/tag: ${m[0].trim().slice(0, 80)}`);
  if (/^\s*\[profile\.release\]/m.test(text) === false && (isWorkspaceRoot || isPackage) && /\[\[bin\]\]|^\s*name\s*=\s*"[^"]*server|^\s*\[dependencies\][\s\S]*\btokio\b/m.test(text)) add('INFO', 'cargo.release-profile', 'server crate without [profile.release] (lto, codegen-units=1, strip)');
  if (!/^\s*\[(workspace\.)?lints/m.test(text) && (isPackage || isWorkspaceRoot)) add('INFO', 'cargo.lints', 'no [lints] / [workspace.lints] table; see skills/code/rust/lints/lints.toml');
  return out;
}

module.exports = { rust, cargoTomlFindings, blankRust };

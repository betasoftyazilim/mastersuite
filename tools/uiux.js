#!/usr/bin/env node
'use strict';

/**
 * Cross-platform UI/UX static gate.
 *
 * This tool deliberately reports limits instead of pretending static inspection
 * proves visual polish, contrast, keyboard traversal or assistive technology.
 * Optional project config: .master-suite-uiux.json, .uiux.config.json or uiux.config.json
 * {
 *   "requireTokens": true,
 *   "minTouchTargetWeb": 44,
 *   "minTouchTargetAndroid": 48,
 *   "minTouchTargetIOS": 44,
 *   "minTargetWpf": 44,
 *   "contrastText": 4.5
 * }
 */
const fs = require('fs');
const path = require('path');
const { parseArgs, walk, readText, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');

const EXTENSIONS = ['.html', '.htm', '.eta', '.ejs', '.njk', '.hbs', '.css', '.scss', '.xaml', '.xml', '.kt', '.kts', '.swift', '.tsx', '.jsx', '.vue', '.svelte', '.razor', '.dart'];
const CONFIG_NAMES = ['.master-suite-uiux.json', '.uiux.config.json', 'uiux.config.json'];
const INTERACTIVE_XAML = /<(?:Button|TextBox|PasswordBox|ComboBox|CheckBox|RadioButton|ToggleButton|Slider|ListBox|ListView|DataGrid|Hyperlink|RepeatButton)\b/i;
const INTERACTIVE_ANDROID = /(?:\b(?:Button|IconButton|clickable|combinedClickable|Modifier\.selectable|Modifier\.toggleable)\b)/;
const INTERACTIVE_IOS = /(?:\bButton\s*\{|\.onTapGesture\s*\{|\.accessibilityAction\s*\()/;

function slash(value) { return String(value).replace(/\\/g, '/'); }
function relative(root, file) { return slash(path.relative(root, file)); }
function hasAny(text, patterns) { return patterns.some((pattern) => pattern.test(text)); }
function numberAfter(text, key) {
  const m = text.match(new RegExp(`${key}\\s*[=:]\\s*["']?([0-9]+(?:\\.[0-9]+)?)`, 'i'));
  return m ? Number(m[1]) : null;
}

function loadConfig(root, requested) {
  const candidates = requested ? [path.resolve(root, requested)] : CONFIG_NAMES.map((name) => path.join(root, name));
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    try { return { file, data: JSON.parse(readText(file)) }; } catch (error) { return { file, error }; }
  }
  return null;
}

function filesFor(target) {
  const abs = path.resolve(target || '.');
  if (!fs.existsSync(abs)) return { abs, files: [], missing: true };
  const files = walk(abs, { exts: EXTENSIONS, limit: 20000, maxBytes: 2 * 1024 * 1024 });
  if (fs.statSync(abs).isFile() && !EXTENSIONS.includes(path.extname(abs).toLowerCase())) return { abs, files: [], missing: false };
  return { abs, files, missing: false };
}

function addWebChecks(file, text, report, config) {
  const rel = file;
  const imgs = [...text.matchAll(/<img\b[^>]*>/gi)];
  for (const [index, tag] of imgs.entries()) {
    if (!/\balt\s*=\s*["'][^"']*["']/i.test(tag[0])) report.fail(`web-img-alt-${index + 1}`, `${rel}: img has no explicit alt text`);
    if (!/\b(?:width|height)\s*=|aspect-ratio/i.test(tag[0])) report.warn(`web-img-size-${index + 1}`, `${rel}: img has no reserved width/height or aspect-ratio evidence`);
  }
  const controls = [...text.matchAll(/<(?:input|select|textarea)\b[^>]*>/gi)];
  for (const [index, match] of controls.entries()) {
    const tag = match[0];
    const hasName = /\b(?:aria-label|aria-labelledby|title)\s*=\s*["'][^"']+["']/i.test(tag);
    const id = (tag.match(/\bid\s*=\s*["']([^"']+)["']/i) || [])[1];
    const linkedLabel = id && new RegExp(`<label\\b[^>]*\\bfor\\s*=\\s*["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i').test(text);
    if (!hasName && !linkedLabel) report.warn(`web-control-name-${index + 1}`, `${rel}: form control has no statically detectable label or accessible name`);
  }
  const buttons = [...text.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];
  for (const [index, match] of buttons.entries()) {
    const attrs = match[1];
    const content = match[2].replace(/<[^>]+>/g, '').replace(/&nbsp;|\s/g, '').trim();
    if (!content && !/\b(?:aria-label|aria-labelledby|title)\s*=/i.test(attrs)) report.warn(`web-icon-button-${index + 1}`, `${rel}: icon-only button has no statically detectable accessible name`);
  }
  return { controls: controls.length, imgs: imgs.length, buttons: buttons.length };
}

function addCssChecks(file, text, report) {
  const hasMotion = /\b(?:transition|animation|transform)\s*:/i.test(text);
  if (hasMotion && !/prefers-reduced-motion/i.test(text)) report.warn('web-reduced-motion', `${file}: motion styles have no prefers-reduced-motion branch`);
  if (!/:focus-visible\b|:focus\b/i.test(text)) report.warn('web-focus', `${file}: no focus/focus-visible selector detected; verify visible keyboard focus`);
  const hasTokens = /--(?:color|space|font|radius|shadow|size)-[a-z0-9-]+\s*:/i.test(text);
  if (!hasTokens) report.info('web-tokens', `${file}: no design-token custom property detected in this stylesheet`);
  return { hasMotion, hasTokens };
}

function addXamlChecks(file, text, report, config) {
  const controls = (text.match(new RegExp(INTERACTIVE_XAML.source, 'gi')) || []).length;
  if (!controls) return { controls: 0 };
  const names = (text.match(/AutomationProperties\.(?:Name|LabeledBy|HelpText)\s*=/gi) || []).length;
  if (!names) report.warn('xaml-automation-name', `${file}: interactive XAML has no AutomationProperties.Name/LabeledBy/HelpText evidence`);
  if (!/FocusVisualStyle\s*=|KeyboardNavigation\.(?:TabNavigation|TabIndex)\s*=|Style\s*=.*Focus/i.test(text)) report.warn('xaml-focus', `${file}: no explicit keyboard focus/tab-order evidence detected`);
  const minW = numberAfter(text, 'MinWidth');
  const minH = numberAfter(text, 'MinHeight');
  const min = Number(config.minTargetWpf || 44);
  if ((minW !== null && minW < min) || (minH !== null && minH < min)) report.warn('xaml-target', `${file}: explicit interactive target is below ${min} DIP`);
  return { controls, names };
}

function addAndroidChecks(file, text, report, config) {
  if (!INTERACTIVE_ANDROID.test(text)) return { controls: 0 };
  const controls = (text.match(INTERACTIVE_ANDROID) || []).length;
  const target = Number(config.minTouchTargetAndroid || 48);
  const hasTarget = new RegExp(`(?:${target}\\.dp|${target}dp|minimumInteractiveComponentSize|sizeIn\\s*\\{[^}]*min(?:Width|Height)\\s*=)`, 'i').test(text);
  if (!hasTarget) report.warn('android-touch-target', `${file}: interactive Android/Compose control has no ${target}dp target or equivalent semantics evidence`);
  if (/Image\s*\(/.test(text) && /clickable|onClick/.test(text) && !/contentDescription|semantics\s*\{/i.test(text)) report.warn('android-image-name', `${file}: clickable image has no contentDescription/semantics evidence`);
  return { controls };
}

function addIosChecks(file, text, report, config) {
  if (!INTERACTIVE_IOS.test(text)) return { controls: 0 };
  const controls = (text.match(INTERACTIVE_IOS) || []).length;
  const target = Number(config.minTouchTargetIOS || 44);
  if (/Image\s*\(/.test(text) && !/accessibilityLabel\s*\(/i.test(text)) report.warn('ios-accessibility-label', `${file}: interactive image has no accessibilityLabel evidence`);
  const frame = text.match(/\.frame\s*\([^)]*(?:width|height)\s*:\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (frame && Number(frame[1]) < target) report.warn('ios-touch-target', `${file}: explicit interactive frame is below ${target} pt`);
  return { controls };
}

function uiux(target, opts = {}) {
  const rep = makeReport('UI/UX cross-platform audit');
  const targetInfo = filesFor(target || '.');
  if (targetInfo.missing) { rep.fail('target', `Path not found: ${target}`); return rep; }
  const root = fs.statSync(targetInfo.abs).isDirectory() ? findProjectRoot(targetInfo.abs) : findProjectRoot(path.dirname(targetInfo.abs));
  const loaded = loadConfig(root, opts.config);
  let config = {};
  if (!loaded) rep.skipped('config', 'No UI/UX config found; default platform thresholds are used');
  else if (loaded.error) rep.fail('config', `${relative(root, loaded.file)} is not valid JSON: ${loaded.error.message}`);
  else { config = loaded.data || {}; rep.pass('config', `${relative(root, loaded.file)} parsed`); }

  if (!targetInfo.files.length) { rep.skipped('files', 'No supported UI source files found'); return rep; }
  const counts = { web: 0, css: 0, xaml: 0, android: 0, ios: 0, other: 0 };
  let webMarkup = false;
  let css = false;
  let tokenEvidence = false;
  for (const file of targetInfo.files) {
    let text;
    try { text = readText(file); } catch { rep.warn('read', `Cannot read ${relative(root, file)}`); continue; }
    const rel = relative(root, file);
    const ext = path.extname(file).toLowerCase();
    if (['.html', '.htm', '.eta', '.ejs', '.njk', '.hbs', '.tsx', '.jsx', '.vue', '.svelte', '.razor'].includes(ext)) {
      counts.web++; webMarkup = true; addWebChecks(rel, text, rep, config);
    } else if (['.css', '.scss'].includes(ext)) {
      counts.css++; css = true; const result = addCssChecks(rel, text, rep); tokenEvidence = tokenEvidence || result.hasTokens;
    } else if (ext === '.xaml') {
      counts.xaml++; addXamlChecks(rel, text, rep, config);
    } else if (['.kt', '.kts', '.xml', '.dart'].includes(ext)) {
      counts.android++; addAndroidChecks(rel, text, rep, config);
    } else if (ext === '.swift') {
      counts.ios++; addIosChecks(rel, text, rep, config);
    } else { counts.other++; }
  }
  if (webMarkup && !css) rep.skipped('web-css', 'Web markup found but no local CSS/SCSS file was in the target; inspect imported styles manually');
  if (webMarkup && css) rep.pass('web-scope', `${counts.web} web source file(s), ${counts.css} stylesheet file(s) inspected`);
  if (counts.xaml) rep.pass('xaml-scope', `${counts.xaml} XAML file(s) inspected; UI Automation and focus checks are static evidence`);
  if (counts.android) rep.pass('android-scope', `${counts.android} Android/Compose-compatible file(s) inspected; emulator/device verification remains required`);
  if (counts.ios) rep.pass('ios-scope', `${counts.ios} Swift file(s) inspected; VoiceOver/device verification remains required`);
  if (!tokenEvidence && (counts.web || counts.css || counts.xaml)) {
    if (config.requireTokens === true) rep.fail('design-tokens', 'UI/UX config requires design tokens but no token custom property evidence was found');
    else rep.skipped('design-tokens', 'No token evidence found; define project tokens or set requireTokens only when the design system is ready');
  } else if (tokenEvidence) rep.pass('design-tokens', 'Design-token custom property evidence found');
  rep.manual('visual-device', 'Manual gate: render at supported breakpoints, keyboard + screen reader, zoom/text scale, contrast and real device/emulator checks are still required');
  if (targetInfo.files.truncated) rep.warn('coverage', 'File walk limit reached; audit scope is incomplete');
  return rep;
}

function run(argv = process.argv.slice(2)) {
  const args = parseArgs(argv, ['config']);
  if (args.help || args.h) {
    console.log('Usage: node tools/uiux.js <path> [--config=<file>] [--json] [--verbose]');
    return 0;
  }
  const target = args._[0] || process.cwd();
  return emit(uiux(target, { config: args.config }), args);
}

module.exports = { uiux, loadConfig, addWebChecks, addCssChecks, addXamlChecks, addAndroidChecks, addIosChecks, run };
if (require.main === module) process.exitCode = run();

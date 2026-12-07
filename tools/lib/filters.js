'use strict';

/**
 * File filters shared by every scanner: generated/vendored/minified/binary files and test fixtures must not
 * produce findings (a 2MB tesseract wasm.js once produced 634 false alarms; fake passwords in tests produced FAILs).
 *
 * Two classification modes. PRECISE (skipReason with opts.root or opts.precise, used by audit.js and lint.js): the path is
 * taken RELATIVE to the scan root, so folders above the project the user pointed at (.../samples/, .../build/, .../tests/)
 * never hide it, and only unambiguous build-output folders count (a bare packages/ cache/ storage/ build/ target/ out/ samples/
 * examples/ specs/ folder is genuine source). LEGACY (no root): the broad bare-name lists, kept for the scanners that walk
 * without their own ignore set (bom, verify, scan, ui, test). An explicitly named file (opts.explicit) is only skipped when
 * it is binary or minified.
 */

const path = require('path');

/** Walk pre-filter kept for the other scanners (scan, ui, language_map): a broad superset of the generated folders. */
const GENERATED_DIRS = new Set(['bin', 'obj', 'node_modules', 'vendor', 'dist', 'build', 'out', 'target', '.git', '.vs', '.idea', 'pods', '.gradle', 'packages', 'testresults', 'coverage', '__pycache__', '.next', '.nuxt', '.svn', '.hg', 'storage', 'cache']);
/** Folder names that are build output in every ecosystem (never genuine source). */
const GENERATED_SEGMENTS = new Set(['bin', 'obj', 'node_modules', 'vendor', 'dist', '.git', '.vs', '.idea', 'pods', '.gradle', 'testresults', '__pycache__', '.next', '.nuxt', '.svn', '.hg']);
/** Ambiguous names (build, target, out, storage, cache, coverage ...) count only with their build-output children. */
const GENERATED_PATHS = [
  /(^|\/)build\/(intermediates|outputs|generated|tmp|kotlin|reports|classes|libs|resources|test-results|jacoco|cmake|cmakefiles)\//i,
  /(^|\/)target\/(debug|release|doc|classes|test-classes|generated-sources|generated-test-sources|surefire-reports|maven-status|maven-archiver)\//i,
  /(^|\/)target\/[^/]+\/(debug|release)\//i,
  /(^|\/)out\/(production|test|artifacts)\//i,
  /(^|\/)storage\/(framework|logs)\//i, /(^|\/)bootstrap\/cache\//i, /(^|\/)var\/cache\//i,
  /(^|\/)coverage\/(lcov-report|lcov\.info|clover\.xml)/i
];
/** Pre-filter for walk(): only the unambiguous names, so folders like packages/ cache/ storage/ build/ stay scannable. */
const WALK_IGNORE = new Set([...GENERATED_SEGMENTS]);
const VENDOR_SEGMENTS = [/(^|\/)assets\/(vendor|vendors|lib|libs|plugins)\//i, /(^|\/)wwwroot\/(lib|vendor)\//i, /(^|\/)(public|static)\/(vendor|libs?)\//i, /(^|\/)third[-_]?party\//i, /(^|\/)bower_components\//i];
const GENERATED_NAMES = [
  /\.min\.(js|css|mjs)$/i, /\.wasm\.js$/i, /(^|[.-])bundle([.-][\w.-]*)?\.(js|css|mjs)$/i, /\.chunk\.js$/i, /\.map$/i, /\.g(\.i)?\.cs$/i, /\.designer\.cs$/i, /\.generated\./i,
  /assemblyinfo\.cs$/i, /\.pb\.(go|js)$/i, /(package-lock|npm-shrinkwrap)\.json$/i, /(composer|yarn|pnpm-lock|cargo)\.lock$/i, /pnpm-lock\.yaml$/i, /\.snap$/i
];
const BINARY_EXT = /\.(png|jpe?g|gif|webp|avif|ico|bmp|svgz|woff2?|ttf|otf|eot|pdf|zip|gz|7z|rar|tar|exe|dll|so|dylib|pdb|class|jar|apk|aab|ipa|wasm|mp[34]|mov|avi|sqlite3?|db|mdb|bak)$/i;
const TEST_SEGMENTS = new Set(['tests', 'test', '__tests__', 'spec', 'fixtures', 'fixture', 'mocks', '__mocks__', 'testdata', 'e2e', 'cypress', 'playwright']);
// A test file name needs a separator or a PascalCase boundary: latest.php / Contest.php / Latest.cs / Fastest.cs are not tests.
const TEST_SEGMENTS_BROAD = new Set([...TEST_SEGMENTS, 'specs', 'samples', 'examples']);
const TEST_NAMES = [/\.(test|spec)\.[a-z]+$/i, /(^|[._-])tests?\.php$/i, /(^|[A-Za-z0-9])Tests?\.php$/, /(^|[A-Za-z0-9])Tests?\.cs$/, /_test\.(go|py)$/i, /^test_.+\.py$/i, /\.fixture\./i];

const norm = (file) => file.replace(/\\/g, '/');

function isBinaryByName(file) { return BINARY_EXT.test(file); }

function isGeneratedPath(file, precise = false) {
  const p = norm(file);
  const parts = p.split('/').map((s) => s.toLowerCase());
  if (parts.slice(0, -1).some((s) => (precise ? GENERATED_SEGMENTS : GENERATED_DIRS).has(s))) return true;
  if (VENDOR_SEGMENTS.some((re) => re.test(p)) || GENERATED_PATHS.some((re) => re.test(p))) return true;
  const base = path.basename(p);
  return GENERATED_NAMES.some((re) => re.test(base));
}

function isTestPath(file, precise = false) {
  const p = norm(file);
  const parts = p.split('/').map((s) => s.toLowerCase());
  if (parts.slice(0, -1).some((s) => (precise ? TEST_SEGMENTS : TEST_SEGMENTS_BROAD).has(s))) return true;
  const base = path.basename(p);
  return TEST_NAMES.some((re) => re.test(base));
}

/** Minified/bundled content: huge, or a few giant lines. */
function looksMinified(content) {
  if (!content) return false;
  if (content.length > 1024 * 1024) return true;
  const lines = content.split('\n');
  const avg = content.length / Math.max(1, lines.length);
  return (content.length > 3000 && lines.length < 5) || avg > 400;
}

/**
 * Returns why a file must be skipped ('binary' | 'generated' | 'minified' | 'test') or null.
 * opts: { includeTests, includeGenerated, skipTests, root, precise, explicit }
 *  - tests are skipped only for rules that opt in via opts.skipTests;
 *  - root: classify the path relative to this folder (folders above it are ignored) in PRECISE mode (precise: true without a root);
 *  - explicit: the file was named by the user; only binary/minified content is skipped.
 */
function skipReason(file, content, opts = {}) {
  if (isBinaryByName(file)) return 'binary';
  const precise = Boolean(opts.root || opts.precise);
  const probe = opts.root ? (path.relative(opts.root, file) || path.basename(file)) : file;
  if (!opts.includeGenerated) {
    if (!opts.explicit && isGeneratedPath(probe, precise)) return 'generated';
    if (content !== undefined && looksMinified(content)) return 'minified';
  }
  if (!opts.explicit && opts.skipTests && !opts.includeTests && isTestPath(probe, precise)) return 'test';
  return null;
}

module.exports = { isBinaryByName, isGeneratedPath, isTestPath, looksMinified, skipReason, GENERATED_DIRS, WALK_IGNORE };

#!/usr/bin/env node
'use strict';

/**
 * Regression suite for tools/audit.js, tools/lint.js, tools/lib/audits.js and tools/lib/filters.js.
 * Builds every fixture in the OS temp folder (ms-audits-lint-*), never touches a real project, needs no installed linter
 * (external linters are replaced by tiny shims on a temporary PATH).   node tools/tests/audits.test.js
 * Exit 0 only when every check passes.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const TOOLS = path.resolve(__dirname, '..');
const AUD = require(path.join(TOOLS, 'lib', 'audits.js'));
const FIL = require(path.join(TOOLS, 'lib', 'filters.js'));
const { audit, toReport } = require(path.join(TOOLS, 'audit.js'));
const LNT = require(path.join(TOOLS, 'lint.js'));

const WIN = process.platform === 'win32';
const NL = '\n';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-audits-lint-'));
const ORIG_PATH = process.env.PATH;
let pass = 0;
let fail = 0;

function check(name, ok, detail) {
  if (ok) { pass++; console.log(`  PASS ${name}`); } else { fail++; console.log(`  FAIL ${name}${detail === undefined ? '' : ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); }
}
const put = (rel, lines) => {
  const p = path.join(TMP, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, Array.isArray(lines) ? lines.join(NL) + NL : lines, 'utf8');
  return p;
};
/** All findings of an audit run: [{rule, sev, file, line, msg}] */
function findings(target, only, extra) {
  const res = audit([target], { only, max: 100000, ...(extra || {}) });
  const out = [];
  for (const [rule, list] of res.findings) for (const f of list) out.push({ rule, ...f });
  return { out, res };
}
const linesOf = (out, rule, file) => out.filter((f) => f.rule === rule && (!file || f.file === file)).map((f) => f.line).sort((a, b) => a - b);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ============================================================ blank(): length and newlines are preserved
{
  const cases = [
    ['php multi-line string', ['$q = "', '  SELECT strtoupper(name)', '  FROM t', '";'].join(NL), { line: ['//'], hash: 'php', multiline: true }],
    ['cs raw string', ['var s = """', '  a "b" c', '  """;', 'x();'].join(NL), { verbatim: true, raw: true, preproc: true }],
    ['cs @$ verbatim', ['var p = @$"first', 'C:\\dir\\{x}', 'third";', 'y();'].join(NL), { verbatim: true, raw: true }],
    ['kotlin raw string', ['val s = """', ' a', ' b', '"""', 'x()'].join(NL), { raw: true }],
    ['swift multi-line', ['let s = """', ' a', ' b', ' """', 'x()'].join(NL), { raw: true }],
    ['sql multi-line string', ["INSERT INTO t VALUES ('a", "b", "c');", 'GO'].join(NL), { line: ['--'], hash: 'sql', multiline: true }],
    ['cs #region apostrophe', ["#region Musteri'nin", 'try { X(); } catch { }', '#endregion'].join(NL), { verbatim: true, raw: true, preproc: true }],
    ['unterminated single-line string', ['var a = "abc', 'var b = 1;'].join(NL), {}],
    ['php heredoc', ['$h = <<<EOT', 'strtoupper(x)', "it's", 'EOT;', 'z();'].join(NL), { line: ['//'], hash: 'php', multiline: true, heredoc: true }],
    ['php html + tags', ["<p>Don't <?= strtoupper($a) ?> there's</p>", '<?php', '$x = 1; // c ?> more', '?>'].join(NL), { line: ['//'], hash: 'php', multiline: true, phpTags: true }]
  ];
  for (const [name, text, opts] of cases) {
    const b = AUD.blank(text, opts);
    check(`blank keeps lines+length: ${name}`, b.split(NL).length === text.split(NL).length && b.length === text.length, `${text.split(NL).length}/${b.split(NL).length} ${text.length}/${b.length}`);
  }
  check('blank hides the body of a php multi-line string', !/strtoupper|SELECT/.test(AUD.blank(cases[0][1], cases[0][2])));
  check('blank hides raw string and heredoc bodies', !/"b"/.test(AUD.blank(cases[1][1], cases[1][2])) && !/strtoupper/.test(AUD.blank(cases[8][1], cases[8][2])));
  check('blank php: html text is blanked, code inside <?= ?> survives', /strtoupper/.test(AUD.blank(cases[9][1], cases[9][2])) && !/there/.test(AUD.blank(cases[9][1], cases[9][2])));
}

// ============================================================ blank(): real line numbers in audits
{
  put('lines/php/multiline.php', ['<?php', '', '$q = "', '  SELECT strtoupper(name)', '  FROM t', '";', '', '$r = strtoupper($name);', 'echo json_encode($r);']);
  put('lines/cs/Raw.cs', ['class A {', '  void M() {', '    var s = """', '      Hello "quoted" // not a comment', '      try { X(); } catch { }', '      """;', '    Console.WriteLine(s);', '    try { Work(); } catch { }', '  }', '}']);
  put('lines/cs/Region.cs', ['class B {', "#region Musteri'nin kayitlari", '  void M() { try { X(); } catch { } }', '#endregion', '}']);
  put('lines/cs/Verbatim.cs', ['class C {', '  void M(string x) {', '    var p = @$"first', 'C:\\dir\\{x}', 'third";', '    try { Work(); } catch { }', '  }', '}']);
  const { out } = findings(path.join(TMP, 'lines'), 'php,csharp');
  check('php multi-line string: turkish-case only on the real call (line 8)', same(linesOf(out, 'php.turkish-case'), [8]), linesOf(out, 'php.turkish-case'));
  check('php multi-line string: json-unicode on line 9', same(linesOf(out, 'php.json-unicode'), [9]), linesOf(out, 'php.json-unicode'));
  check('cs raw string: empty-catch only on line 8', same(linesOf(out, 'csharp.empty-catch', 'cs/Raw.cs'), [8]), linesOf(out, 'csharp.empty-catch', 'cs/Raw.cs'));
  check('cs #region apostrophe: empty-catch on line 3', same(linesOf(out, 'csharp.empty-catch', 'cs/Region.cs'), [3]), linesOf(out, 'csharp.empty-catch', 'cs/Region.cs'));
  check('cs @$ verbatim string: empty-catch on line 6', same(linesOf(out, 'csharp.empty-catch', 'cs/Verbatim.cs'), [6]), linesOf(out, 'csharp.empty-catch', 'cs/Verbatim.cs'));
}

// ============================================================ C# rules
{
  put('cs/AsyncVoid.cs', ['class H {',
    '  private async void OnClick(object sender, System.Windows.RoutedEventArgs e) { await X(); }',
    '  private async void OnGeneric(object? sender, Foo foo) { await X(); }',
    '  protected override async void OnShortcut(Key key) { await X(); }',
    '  public async void Generic<T>(T item) { await X(); }',
    '  public async void Plain() { await X(); }',
    '}']);
  put('cs/Disp.cs', ['class D {',
    '  private readonly HttpClient _a = new HttpClient();',
    '  public D(HttpClient h) {',
    '    _http = h ?? new HttpClient();',
    '    _http2 = true ? new HttpClient() : new HttpClient();',
    '  }',
    '  void Bad() { var c = new HttpClient(); c.Get(); }',
    '  void M1() { var serial = new SerialPort("COM1"); using (serial) { serial.Open(); } }',
    '  void M2() { var conn = new SqliteConnection("x"); try { conn.Open(); } finally { conn.Dispose(); } }',
    '  Stream M3() { var s = new FileStream("a", FileMode.Open); return s; }',
    '  Foo M4() { var c = new SqlConnection("x"); return new Foo(c); }',
    '  void M5() { var r = new StreamReader("a"); r.ReadToEnd(); }',
    '  void M6() { var ms = new MemoryStream(); ms.Write(); }',
    '}']);
  put('cs/Misc.cs', ['using Barkodlu.ViewModels;',
    'class A { int total; void M(int[] xs) { foreach (var x in xs) { total += x; } } }',
    'class B { void M(int[] xs) { string total = ""; foreach (var x in xs) { total += x; } } }',
    'class Plain { void S() { Thread.Sleep(50); } }',
    'class Misc { async Task M() {',
    '  var a = Task.FromResult(1).Result;',
    '  Task.Run(() => Init()).GetAwaiter().GetResult();',
    '  var z = LoadAsync().Result;',
    '  var q = Task.Run(() => 1).Result;',
    '} }']);
  put('cs/Win.cs', 'class Win : Window { void S() { Thread.Sleep(50); } }');
  const { out } = findings(path.join(TMP, 'cs'), 'csharp');
  check('async-void: only the generic and the plain method are reported', same(linesOf(out, 'csharp.async-void', 'AsyncVoid.cs'), [5, 6]), linesOf(out, 'csharp.async-void', 'AsyncVoid.cs'));
  check('httpclient-new: one report for the local, none for fields/assignments', same(linesOf(out, 'csharp.httpclient-new', 'Disp.cs'), [7]), linesOf(out, 'csharp.httpclient-new', 'Disp.cs'));
  check('missing-using: only the undisposed StreamReader (MemoryStream ignored)', same(linesOf(out, 'csharp.missing-using', 'Disp.cs'), [12]), linesOf(out, 'csharp.missing-using', 'Disp.cs'));
  check('string-concat-loop: only the scope of the string declaration', same(linesOf(out, 'csharp.string-concat-loop', 'Misc.cs'), [3]), linesOf(out, 'csharp.string-concat-loop', 'Misc.cs'));
  check('thread-sleep-ui: needs a UI base class, not a using of ViewModels', linesOf(out, 'csharp.thread-sleep-ui', 'Misc.cs').length === 0 && same(linesOf(out, 'csharp.thread-sleep-ui', 'Win.cs'), [1]), out.filter((f) => f.rule === 'csharp.thread-sleep-ui'));
  const bc = out.filter((f) => f.rule === 'csharp.blocking-call' && f.file === 'Misc.cs');
  check('blocking-call: FromResult ignored, Task.Run(..).GetAwaiter().GetResult() idiom is INFO, real blocking is WARN', same(bc.map((f) => `${f.line}:${f.sev}`).sort(), ['7:INFO', '8:WARN', '9:WARN']), bc.map((f) => `${f.line}:${f.sev}`));
}

// ============================================================ XAML rules
{
  put('xaml/Virt.xaml', ['<Window>', '<StackPanel>',
    '  <Border Height="300"><DataGrid x:Name="G1" /></Border>',
    '  <Grid Height="200"><ListView/></Grid>',
    '  <DataGrid x:Name="G2"/>',
    '  <Border MinHeight="100"><DataGrid x:Name="G3"/></Border>',
    '  <ListBox VirtualizingStackPanel.IsVirtualizing="False"/>',
    '  <DataGrid x:Name="G4" EnableRowVirtualization="False" MaxHeight="200"/>',
    '</StackPanel>', '</Window>']);
  put('xaml/Horiz.xaml', '<Window><Grid><StackPanel Orientation="Horizontal"><ListBox/></StackPanel></Grid></Window>');
  put('xaml/Self.xaml', ['<Window><Grid>',
    '  <DataGrid x:Name="G1" CanUserReorderColumns="True" />',
    '  <DataGrid x:Name="G2" CanUserReorderColumns="False"><DataGrid.Columns>',
    '    <DataGridTextColumn DisplayIndex="0"/><DataGridTextColumn DisplayIndex="0"/><DataGridTextColumn DisplayIndex="5"/>',
    '  </DataGrid.Columns></DataGrid>',
    '  <DataGrid x:Name="G3"><DataGrid.Columns><DataGridTextColumn DisplayIndex="0"/><DataGridTextColumn DisplayIndex="1"/></DataGrid.Columns></DataGrid>',
    '</Grid></Window>']);
  const { out } = findings(path.join(TMP, 'xaml'), 'xaml');
  check('no-virtualization: fixed Height/MaxHeight ancestors are fine, MinHeight is not', same(linesOf(out, 'xaml.no-virtualization', 'Virt.xaml'), [5, 6, 7]), linesOf(out, 'xaml.no-virtualization', 'Virt.xaml'));
  check('virtualization-off: IsVirtualizing=False and EnableRowVirtualization=False', same(linesOf(out, 'xaml.virtualization-off', 'Virt.xaml'), [7, 8]), linesOf(out, 'xaml.virtualization-off', 'Virt.xaml'));
  check('no-virtualization: horizontal StackPanel inside a Grid is ignored', linesOf(out, 'xaml.no-virtualization', 'Horiz.xaml').length === 0);
  check('datagrid-reorder: only the explicit False (line 3), absent attribute is silent', same(linesOf(out, 'xaml.datagrid-reorder', 'Self.xaml'), [3]), linesOf(out, 'xaml.datagrid-reorder', 'Self.xaml'));
  check('displayindex: belongs to the grid that owns the columns (line 3), not the self-closing one', same(linesOf(out, 'xaml.displayindex', 'Self.xaml'), [3]), linesOf(out, 'xaml.displayindex', 'Self.xaml'));
}

// ============================================================ Mobile rules
{
  put('mob/app/src/main/AndroidManifest.xml', ['<manifest xmlns:android="http://schemas.android.com/apk/res/android">',
    '  <application android:allowBackup="true" android:dataExtractionRules="@xml/rules" android:networkSecurityConfig="@xml/nsc" android:usesCleartextTraffic="true">',
    '    <activity android:name=".Main" android:exported="true">',
    '      <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>',
    '    </activity>',
    '    <activity android:name=".Link" android:exported="true">',
    '      <intent-filter><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><category android:name="android.intent.category.BROWSABLE"/></intent-filter>',
    '    </activity>',
    '    <service android:name=".Svc" android:exported="true"/>',
    '    <receiver android:name=".Rcv" android:exported="true"><intent-filter><action android:name="x.Y"/></intent-filter></receiver>',
    '  </application>', '</manifest>']);
  put('mob/app/src/debug/AndroidManifest.xml', '<manifest><application android:debuggable="true" android:usesCleartextTraffic="true"/></manifest>');
  put('mob/lib2/build.gradle', ["apply plugin: 'com.android.library'", 'android { defaultConfig { targetSdkVersion 30 } buildTypes { release { minifyEnabled false } } }']);
  put('mob/lib2/src/main/AndroidManifest.xml', '<manifest><application android:icon="@mipmap/i"/></manifest>');
  put('mob/app2/build.gradle', ["apply plugin: 'com.android.application'", 'android { defaultConfig { targetSdkVersion 35 } }']);
  put('mob/app2/src/main/AndroidManifest.xml', '<manifest><application android:label="x"/></manifest>');
  put('mob/app3/src/main/AndroidManifest.xml', '<manifest><application android:debuggable="true" android:allowBackup="false"/></manifest>');
  put('mob/app4/build.gradle', ["apply plugin: 'com.android.application'", 'android {', '  defaultConfig { targetSdkVersion 35 }', '  buildTypes {', '    debug { minifyEnabled false }', '    release {', '      minifyEnabled true', '      signingConfig signingConfigs.debug', '    }', '  }', '}']);
  put('mob/app5/build.gradle.kts', ['plugins { id("com.android.application") }', 'android {', '  defaultConfig { targetSdk = 34 }', '  buildTypes {', '    release {', '      isMinifyEnabled = false', '      signingConfig = signingConfigs.getByName("debug")', '    }', '  }', '}']);
  put('mob/cap/android/variables.gradle', ['ext {', '  targetSdkVersion = 33', '}']);
  put('mob/Ui.kt', ['import android.content.Context', 'class VM : ViewModel() {',
    '    var uiState by mutableStateOf(UiState())', '    private val _count = mutableStateOf(0)',
    '    companion object {', '        fun create(context: Context): Repo = Repo()', '        private var leaked: Context? = null', '    }', '}',
    '@Composable', 'fun Screen() {', '    val text = remember {', '        mutableStateOf("")', '    }', '    val bad = mutableStateOf(2)', '}']);
  const { out } = findings(path.join(TMP, 'mob'), 'mobile');
  const at = (rule, file) => linesOf(out, rule, file);
  const exp = out.filter((f) => f.rule === 'mobile.exported').map((f) => `${f.line}:${f.sev}`).sort();
  check('exported: launcher activity is fine, deep link is INFO, service/receiver are WARN', same(exp, ['10:WARN', '6:INFO', '9:WARN']), exp);
  check('network security config silences cleartext; dataExtractionRules silences allow-backup', at('mobile.cleartext', 'app/src/main/AndroidManifest.xml').length === 0 && at('mobile.allow-backup', 'app/src/main/AndroidManifest.xml').length === 0);
  check('debug source set manifest is not audited', out.filter((f) => f.file === 'app/src/debug/AndroidManifest.xml').length === 0);
  check('debuggable in a main manifest is still a FAIL', out.some((f) => f.rule === 'mobile.debuggable' && f.sev === 'FAIL' && f.file === 'app3/src/main/AndroidManifest.xml'));
  check('allow-backup: absent attribute on an app (targetSdk 35) warns, a library does not', same(at('mobile.allow-backup', 'app2/src/main/AndroidManifest.xml'), [1]) && at('mobile.allow-backup', 'lib2/src/main/AndroidManifest.xml').length === 0, out.filter((f) => f.rule === 'mobile.allow-backup'));
  check('library modules skip target-sdk and minify rules', out.filter((f) => f.file === 'lib2/build.gradle').length === 0);
  check('old-target-sdk: 35 is below 36, 34 is below 35, variables.gradle is read', same(at('mobile.old-target-sdk', 'app4/build.gradle'), [3]) && same(at('mobile.old-target-sdk', 'app5/build.gradle.kts'), [3]) && same(at('mobile.old-target-sdk', 'cap/android/variables.gradle'), [2]) && at('mobile.old-target-sdk', 'app2/build.gradle').length === 1);
  check('no-minify is scoped to the release block (Groovy and Kotlin DSL)', at('mobile.no-minify', 'app4/build.gradle').length === 0 && same(at('mobile.no-minify', 'app5/build.gradle.kts'), [6]), out.filter((f) => f.rule === 'mobile.no-minify'));
  check('release signed with the debug key is reported (Groovy and Kotlin DSL)', same(at('mobile.release-debug-signing', 'app4/build.gradle'), [8]) && same(at('mobile.release-debug-signing', 'app5/build.gradle.kts'), [7]));
  check('compose-no-remember: only the bare mutableStateOf inside a composable', same(at('mobile.compose-no-remember', 'Ui.kt'), [15]), at('mobile.compose-no-remember', 'Ui.kt'));
  check('static-context: only stored Context properties in the companion', same(at('mobile.static-context', 'Ui.kt'), [7]), at('mobile.static-context', 'Ui.kt'));
}

// ============================================================ SQL rules
{
  put('sql/bt.sql', ['UPDATE #t SET a = 1 WHERE id = 5;', 'SELECT 1;', 'UPDATE dbo.people SET active = 0;']);
  put('sql/join.sql', ["UPDATE u SET u.name='y' FROM dbo.people u JOIN dbo.roles r ON r.id=u.role_id;", 'DELETE p FROM dbo.people p INNER JOIN dbo.roles r ON r.id=p.role_id;', 'UPDATE t SET a = 1;', 'DELETE FROM t;']);
  put('sql/mysql.sql', ['ALTER TABLE t1 ADD COLUMN c INT NOT NULL;', 'ALTER TABLE `t2` ADD COLUMN `c` INT NOT NULL;', 'DROP TABLE t3;', 'DROP TABLE `t4`;',
    'ALTER TABLE t5 MODIFY COLUMN c BIGINT;', 'ALTER TABLE `t6` MODIFY COLUMN `c` BIGINT;',
    'ALTER TABLE `t` ADD COLUMN `a` INT NULL, ADD COLUMN `b` INT NOT NULL;', 'ALTER TABLE `t` ADD CONSTRAINT chk CHECK (`c` IS NOT NULL);', 'ALTER TABLE `t` ADD COLUMN `ok` INT NOT NULL DEFAULT 0;']);
  put('sql/tsql.sql', ['UPDATE dbo.people SET active = 0', 'GO', 'DELETE FROM dbo.people', 'GO', 'UPDATE dbo.people SET active = 1 WHERE id = 3', 'GO',
    "IF EXISTS (SELECT * FROM dbo.people WHERE id = 1) PRINT 'x';", 'ALTER TABLE dbo.people ALTER COLUMN name NVARCHAR(200) NOT NULL;', 'SELECT * FROM dbo.people;']);
  put('sql/multi.sql', ["INSERT INTO t VALUES ('line one", 'DELETE FROM t', "line three');", 'DELETE FROM u;']);
  put('sql/migrations/0001_users.php', ['<?php', '$pdo->exec("DELETE FROM users");', "$pdo->exec('UPDATE users SET active = 0');",
    '$pdo->exec("ALTER TABLE users ADD COLUMN age INT NOT NULL");', '$pdo->exec("DROP TABLE old_users");', '$pdo->exec("UPDATE users SET a = 1 " . $where);',
    '$pdo->exec("UPDATE users SET a = 1 WHERE id = 3");', '// $pdo->exec("DELETE FROM commented");', 'function down($pdo) { $pdo->exec("DROP TABLE users"); }']);
  const { out } = findings(path.join(TMP, 'sql'), 'sql');
  const at = (rule, file) => linesOf(out, rule, file);
  check('T-SQL #temp tables are not comments (no false FAIL, real FAIL kept)', same(at('sql.no-where', 'bt.sql'), [3]), at('sql.no-where', 'bt.sql'));
  check('UPDATE/DELETE with JOIN are filtered; plain ones are not', same(at('sql.no-where', 'join.sql'), [3, 4]), at('sql.no-where', 'join.sql'));
  check('backtick identifiers: add-notnull, destructive, rewrite-table behave like unquoted', same(at('sql.add-notnull-no-default', 'mysql.sql'), [1, 2, 7]) && same(at('sql.destructive', 'mysql.sql'), [3, 4]) && same(at('sql.rewrite-table', 'mysql.sql'), [5, 6]), out.filter((f) => f.file === 'mysql.sql'));
  check('GO splits batches: both unfiltered statements are found', same(at('sql.no-where', 'tsql.sql'), [1, 3]), at('sql.no-where', 'tsql.sql'));
  check('select-star skips EXISTS(SELECT *); T-SQL ALTER COLUMN is a rewrite', same(at('sql.select-star', 'tsql.sql'), [9]) && same(at('sql.rewrite-table', 'tsql.sql'), [8]), out.filter((f) => f.file === 'tsql.sql'));
  check('multi-line SQL string is not parsed as statements', same(at('sql.no-where', 'multi.sql'), [4]), at('sql.no-where', 'multi.sql'));
  const mig = 'migrations/0001_users.php';
  check('php migration: SQL in string literals is audited (no-where, concatenated statement skipped)', same(at('sql.no-where', mig), [2, 3]), at('sql.no-where', mig));
  check('php migration: add-notnull and destructive found, down() ignored', same(at('sql.add-notnull-no-default', mig), [4]) && same(at('sql.destructive', mig), [5]), out.filter((f) => f.file === mig));
}

// ============================================================ PHP rules
{
  put('php/nullable.php', ['<?php', 'declare(strict_types=1);', 'class N {',
    '    public function __construct(private Foo $foo = null) {}',
    '    public function plain(Foo $x = null) {}',
    '    public function union(int|string $x = null) {}',
    '    public function withParens(array $a = array(), Foo $y = null) {}',
    '    public function attr(#[SensitiveParameter] string $p = null) {}',
    '    public function ok(?Foo $a = null, mixed $b = null, int|null $c = null, $d = null) {}',
    '}', '$f = function (Foo $z = null) { return $z; };', '$g = fn (Foo $z = null) => $z;']);
  put('php/json.php', ['<?php', 'declare(strict_types=1);', "header('Content-Type: application/json', true, 200);", 'header("Content-Type: application/json");',
    "header('Content-Type: application/json; charset=utf-8');", "header('Content-Type: application/json;charset=UTF-8', true);"]);
  const { out } = findings(path.join(TMP, 'php'), 'php');
  check('implicit-nullable: union, promoted, after array(), attribute, closure and fn', same(linesOf(out, 'php.implicit-nullable', 'nullable.php'), [4, 5, 6, 7, 8, 11, 12]), linesOf(out, 'php.implicit-nullable', 'nullable.php'));
  check('json-charset: extra header arguments are handled, charset silences', same(linesOf(out, 'php.json-charset', 'json.php'), [3, 4]), linesOf(out, 'php.json-charset', 'json.php'));
}

// ============================================================ filters
{
  const t = (p) => FIL.isTestPath(p, true); // precise mode (what audit.js and lint.js use)
  check('isTestPath: latest/Contest/Latest/Protest/Fastest/Attest are not tests', ['app/latest.php', 'Contest.php', 'src/Latest.cs', 'Protest.cs', 'Fastest.cs', 'Attest.cs'].every((p) => !t(p)));
  check('isTestPath: UserTest.php, FooTests.cs, test.php, tests/x.cs are tests', ['UserTest.php', 'src/FooTests.cs', 'a/test.php', 'tests/x.cs', 'a/user_test.php'].every((p) => t(p)));
  check('isTestPath: samples/examples/specs folders are real source', ['src/Data/Samples/Seed.cs', 'docs/examples/a.php', 'app/specs/Plan.cs'].every((p) => !t(p)));
  const g = (p) => FIL.isGeneratedPath(p, true);
  check('isGeneratedPath: bundle.php, Bundle.cs and bare packages/cache/storage/build/target/out folders are source', ['app/bundle.php', 'Bundle.cs', 'themes/admin/packages/index.php', 'settings/cache/index.php', 'src/Storage/FileStorage.cs', 'src/Build/Runner.cs', 'src/Target/A.cs', 'out/a.php'].every((p) => !g(p)));
  check('isGeneratedPath: real build output is still skipped', ['app.bundle.js', 'a/bin/x.cs', 'a/obj/x.cs', 'storage/framework/views/a.php', 'app/build/intermediates/x.xml', 'a/target/debug/x.rs', 'bootstrap/cache/a.php', 'node_modules/x/a.js'].every((p) => g(p)));
  check('legacy mode (no root) keeps the broad bare-name lists for the other scanners', FIL.isGeneratedPath('x/cache/a.php') && FIL.isGeneratedPath('x/packages/a.php') && FIL.isTestPath('x/samples/a.php') && FIL.skipReason('x/cache/a.php') === 'generated' && FIL.skipReason('x/cache/a.php', undefined, { root: 'x' }) === null);
  check('skipReason: ancestors above the root never hide a project', FIL.skipReason(path.join(TMP, 'samples', 'build', 'proj', 'src', 'A.cs'), undefined, { skipTests: true, root: path.join(TMP, 'samples', 'build', 'proj') }) === null);
  check('skipReason: a tests/ folder below the root is still a test', FIL.skipReason(path.join(TMP, 'proj', 'tests', 'A.cs'), undefined, { skipTests: true, root: path.join(TMP, 'proj') }) === 'test');
  check('skipReason: explicit file is only skipped when binary', FIL.skipReason(path.join(TMP, 'proj', 'tests', 'A.cs'), undefined, { skipTests: true, explicit: true }) === null && FIL.skipReason('a/logo.png', undefined, { explicit: true }) === 'binary');
  const proj = 'samples/build/myproj';
  put(`${proj}/src/Real.cs`, 'class A { void M() { try { X(); } catch { } } }');
  put(`${proj}/tests/FooTests.cs`, 'class T { void M() { try { X(); } catch { } } }');
  const dirRun = findings(path.join(TMP, proj), 'csharp');
  check('audit of a project under .../samples/build/: Real.cs is audited, tests/ stays skipped', same(linesOf(dirRun.out, 'csharp.empty-catch'), [1]) && dirRun.out.every((f) => f.file === 'src/Real.cs') && dirRun.res.skippedBy.get('test') === 1, [dirRun.out, [...dirRun.res.skippedBy]]);
  const fileRun = findings(path.join(TMP, proj, 'tests', 'FooTests.cs'), 'csharp');
  check('audit of an explicit file inside tests/ audits it', fileRun.out.length === 1 && fileRun.out[0].rule === 'csharp.empty-catch', fileRun.out);
  const empty = audit([path.join(TMP, proj, 'tests')], {});
  const msg = toReport(empty, 't').rows().map((r) => r.msg).join(' ');
  check('"no supported files" message names how many files were skipped and why', /1 file\(s\) skipped \(1 test/.test(msg), msg);
}

// ============================================================ audit.js: walk budget, JSON shape, CLI exit codes
{
  const big = path.join(TMP, 'big');
  fs.mkdirSync(path.join(big, 'a'), { recursive: true });
  fs.mkdirSync(path.join(big, 'z'), { recursive: true });
  fs.writeFileSync(path.join(big, 'a', 'Bad.cs'), 'class A { void M() { try { X(); } catch { } } }', 'utf8');
  for (let i = 0; i < 8100; i++) fs.writeFileSync(path.join(big, 'z', `img${i}.txt`), 'x', 'utf8');
  const bigRun = findings(big, 'csharp');
  check('8100 unrelated files do not hide the C# file (walk is limited to audited suffixes)', same(linesOf(bigRun.out, 'csharp.empty-catch'), [1]) && !bigRun.res.truncated, [bigRun.out.length, bigRun.res.truncated]);
  const many = path.join(TMP, 'many');
  fs.mkdirSync(many, { recursive: true });
  for (let i = 0; i < 8010; i++) fs.writeFileSync(path.join(many, `c${i}.cs`), 'class C {}', 'utf8');
  const manyRes = audit([many], { only: 'csharp' });
  check('a truncated file list is reported as a WARN row', manyRes.truncated === 1 && toReport(manyRes, 't').rows().some((r) => r.id === 'audit.truncated' && r.status === 'WARN'));

  const cli = (script, args) => spawnSync(process.execPath, [path.join(TOOLS, script), ...args], { encoding: 'utf8' });
  const ghost = path.join(TMP, 'does-not-exist');
  const a1 = cli('audit.js', [ghost]);
  const l1 = cli('lint.js', [ghost]);
  check('audit.js: missing path exits 2 with a message', a1.status === 2 && /path not found/.test(a1.stderr), [a1.status, a1.stderr]);
  check('lint.js: missing path exits 2 with a message', l1.status === 2 && /path not found/.test(l1.stderr), [l1.status, l1.stderr]);
  const j1 = cli('audit.js', [path.join(TMP, 'cs'), '--only=csharp', '--json']);
  let shape = null;
  try { shape = JSON.parse(j1.stdout); } catch (e) { shape = null; }
  check('audit.js --json keeps the report shape (summary, rows[status,id,msg], text) and exit 0 without FAIL', shape && shape.summary && Array.isArray(shape.rows) && shape.rows.every((r) => r.status && r.id && typeof r.msg === 'string') && typeof shape.text === 'string' && j1.status === 0, j1.status);
  const j2 = cli('audit.js', [path.join(TMP, 'sql'), '--only=sql']);
  check('audit.js exits 1 when a FAIL row exists', j2.status === 1, j2.status);
}

// ============================================================ lint.js: pure parsers and arguments
{
  const ad = (id) => LNT.ADAPTERS.find((a) => a.id === id);
  const sp = ad('spectral').parse(JSON.stringify([{ code: 'oas3-api-servers', message: 'servers must be present', severity: 0, source: 'openapi.yaml', range: { start: { line: 2, column: 1 } } }]), '', {});
  check('spectral: parses JSON severity, source and one-based line', sp.length === 1 && sp[0].sev === 'fail' && sp[0].file === 'openapi.yaml' && sp[0].line === 3, sp);
  const kc = ad('kubeconform').parse(JSON.stringify({ resources: [{ filename: 'deploy.yaml', kind: 'Deployment', status: 'INVALID', msg: 'bad schema' }] }), '', {});
  check('kubeconform: invalid resource becomes FAIL', kc.length === 1 && kc[0].sev === 'fail' && /Deployment INVALID/.test(kc[0].msg), kc);
  const tf = ad('tflint').parse(JSON.stringify({ issues: [{ rule: { name: 'terraform_required_providers', severity: 'ERROR' }, message: 'provider is missing', range: { filename: 'main.tf', start: { line: 4 } } }] }), '', {});
  check('tflint: parses issue rule, file and line', tf.length === 1 && tf[0].sev === 'fail' && tf[0].file === 'main.tf' && tf[0].line === 4, tf);
  const es = ad('eslint').parse(JSON.stringify([{ filePath: 'src/app.ts', messages: [{ ruleId: '@typescript-eslint/no-explicit-any', severity: 2, line: 7, message: 'Unexpected any' }] }]), '', {});
  check('eslint: parses formatter JSON into a FAIL row', es.length === 1 && es[0].sev === 'fail' && es[0].line === 7 && /no-explicit-any/.test(es[0].msg), es);
  const dna = ad('dotnet-package-audit').parse(JSON.stringify({ projects: [{ path: 'App.csproj', frameworks: [{ topLevelPackages: [{ id: 'Example.Package', resolvedVersion: '1.0.0', vulnerabilities: [{ severity: 'High', advisoryUrl: 'https://example.test/advisory' }] }] }] }] }), '', {});
  check('dotnet package audit: parses project vulnerability JSON', dna.length === 1 && dna[0].sev === 'fail' && dna[0].file === 'App.csproj' && /Example\.Package/.test(dna[0].msg), dna);
  const sq = ad('sqlfluff').parse(JSON.stringify([{ filepath: 'a.sql', violations: [{ start_line_no: 3, start_line_pos: 8, code: 'LT01', description: 'Expected only single space.', name: 'layout.spacing', warning: false }] }]), '', {});
  check('sqlfluff: reads start_line_no (and the old line_no)', sq.length === 1 && sq[0].line === 3 && ad('sqlfluff').parse(JSON.stringify([{ filepath: 'a.sql', violations: [{ line_no: 5, code: 'X', description: 'd' }] }]), '', {})[0].line === 5, sq);
  const swk = ad('squawk').parse(JSON.stringify([{ file: 'a.sql', line: 0, column: 0, level: 'Warning', message: 'adding a NOT NULL field requires exclusive locks', help: 'Make the field nullable', rule_name: 'adding-not-nullable-field', column_end: 10, line_end: 0 }]), '', {});
  check('squawk: reads message and converts the 0-based line', swk.length === 1 && swk[0].line === 1 && /adding-not-nullable-field: adding a NOT NULL/.test(swk[0].msg), swk);
  const swkOld = ad('squawk').parse(JSON.stringify([{ file: 'a.sql', line: 4, rule_name: 'r', messages: ['old', 'shape'] }]), '', {});
  check('squawk: the old messages[] shape still parses', swkOld.length === 1 && swkOld[0].line === 4 && /r: old shape/.test(swkOld[0].msg), swkOld);
  const c = { reportFile: path.join(TMP, 'x.json'), files: [], cwd: TMP };
  const pgFile = put('sqlf/pg.sql', 'CREATE INDEX CONCURRENTLY i ON t (a);');
  const myFile = put('sqlf/my.sql', 'CREATE TABLE `t` (id INT AUTO_INCREMENT) ENGINE=InnoDB;');
  const msFile = put('sqlf/ms.sql', ['CREATE TABLE [dbo].[t] (id INT)', 'GO'].join(NL));
  const sqc = { files: [pgFile, myFile], dialect: undefined };
  ad('squawk').prep(sqc);
  check('squawk: runs only on PostgreSQL-looking files unless --dialect=postgres', sqc.files.length === 1 && sqc.files[0] === pgFile && ad('squawk').skip({ files: [] }) !== null);
  const forced = { files: [myFile], dialect: 'postgres' };
  ad('squawk').prep(forced);
  check('squawk: --dialect=postgres forces every file', forced.files.length === 1);
  check('sqlfluff dialect is inferred (mysql, tsql, postgres, ansi fallback)', LNT.inferSqlDialect([myFile]) === 'mysql' && LNT.inferSqlDialect([msFile]) === 'tsql' && LNT.inferSqlDialect([pgFile]) === 'postgres' && LNT.inferSqlDialect([put('sqlf/plain.sql', 'SELECT a FROM t;')]) === 'ansi');
  check('ruff/php-cs-fixer run without cache files', ad('ruff').args('x').includes('--no-cache') && ad('php-cs-fixer').args('x').includes('--using-cache=no'));
  check('composer-audit audits the lock file', ad('composer-audit').args().includes('--locked'));
  const sg = ad('semgrep').args('x');
  check('semgrep: default config p/default with metrics off', sg.includes('p/default') && sg.includes('--metrics=off') && !sg.includes('auto'), sg);
  check('htmlhint ignores vendor/bin/obj/build/dist; detekt also looks for detekt-cli', ad('htmlhint').args('x').join(' ').includes('**/vendor/**') && ad('detekt').exes.includes('detekt-cli'));
  const df = ad('dotnet-format');
  check('dotnet-format is opt-in and verifies all formatting with --no-restore', df.explicit === true && df.args('.', { solution: 'a.sln' }).includes('--no-restore') && df.args('.', { solution: 'a.sln' }).includes('--verify-no-changes'));
  const sol = (list) => LNT.pickSolution(list.map((p) => path.join(TMP, p)), TMP);
  check('solution pick: the shallowest root solution wins over a docs sample', sol(['docs/04/ref/GIB/GIB.sln', 'yapi/App.slnx', 'a/b/c/Deep.sln']) === path.join(TMP, 'yapi/App.slnx') && sol(['docs/x/Sample.sln', 'src/App/App.csproj']) === path.join(TMP, 'src/App/App.csproj') && sol(['docs/x/Sample.sln']) === null);
  const gl = ad('golangci-lint');
  check('golangci-lint: v2 json output flag, retry with the v1 flag', gl.args('.', { reportFile: 'R' }).join(' ') === 'run --output.json.path=R' && gl.retry.when.test('Error: unknown flag: --output.json.path') && gl.retry.args().join(' ') === 'run --out-format json');
  const gk = ad('gitleaks');
  check('gitleaks: dir + --redact (detect only as a fallback)', gk.args('T', { reportFile: 'R' })[0] === 'dir' && gk.args('T', { reportFile: 'R' }).includes('--redact') && gk.retry.args('T', { reportFile: 'R' })[0] === 'detect');
}

// ============================================================ lint.js: shims on a temporary PATH (Windows)
if (WIN) {
  const bin = path.join(TMP, 'bin dir');
  fs.mkdirSync(bin, { recursive: true });
  const shim = (name, js, withSh) => {
    fs.writeFileSync(path.join(bin, `${name}.js`), js, 'utf8');
    fs.writeFileSync(path.join(bin, `${name}.cmd`), `@echo off\r\n"${process.execPath}" "%~dp0${name}.js" %*\r\n`, 'utf8');
    if (withSh !== false) fs.writeFileSync(path.join(bin, name), '#!/bin/sh\nexit 1\n', 'utf8'); // extensionless sh shim, like npm and composer create
  };
  const log = (name) => path.join(bin, `${name}.argv.log`);
  const logLine = (name) => `require('fs').appendFileSync(${JSON.stringify(log(name))}, JSON.stringify(process.argv.slice(2)) + '\\n');`;
  process.env.PATH = bin + path.delimiter + ORIG_PATH;
  const lintRows = (dir, only, extra) => LNT.lint(dir, { only, ...(extra || {}) }).rows();

  // which(): never the extensionless shim
  shim('ms-fake1', 'process.exit(0);');
  const w = LNT.which({ exe: 'ms-fake1' }, TMP);
  check('which(): the .cmd is chosen, not the extensionless sh shim', typeof w === 'string' && /\.cmd$/i.test(w), w);
  fs.writeFileSync(path.join(bin, 'ms-fake2'), '#!/bin/sh\nexit 1\n', 'utf8');
  check('which(): an extensionless-only tool counts as not installed', LNT.which({ exe: 'ms-fake2' }, TMP) === null);

  // biome shim: runs, args arrive intact (directory with a space)
  shim('biome', `${logLine('biome')}\nconsole.log('a.js:1:1: error: bad thing');\nprocess.exit(1);`);
  const lintDir = path.join(TMP, 'lint proj s g');
  put('lint proj s g/a.js', 'var a = 1;\n');
  let rows = lintRows(lintDir, 'biome');
  check('lint: a tool that has an extensionless sh shim next to its .cmd runs (no ENOENT)', rows.some((r) => r.id === 'lint.biome' && r.status === 'FAIL' && /a\.js:1/.test(r.msg)) && fs.existsSync(log('biome')), rows);

  rows = lintRows(lintDir, 'ruff, biome');
  check('lint --only values are trimmed', rows.some((r) => r.id === 'lint.biome' && r.status === 'FAIL'), rows);

  // golangci-lint v2 and v1
  shim('golangci-lint', `${logLine('golangci-lint')}
const fs = require('fs');
const a = process.argv.slice(2);
const issues = JSON.stringify({ Issues: [{ FromLinter: 'govet', Text: 'bad thing', Pos: { Filename: 'a.go', Line: 7, Column: 2 } }] });
const p = a.find((x) => x.startsWith('--output.json.path='));
if (p && process.env.MS_FAKE_GO === 'v1') { console.error('Error: unknown flag: --output.json.path'); process.exit(3); }
if (p) { fs.writeFileSync(p.slice(p.indexOf('=') + 1), issues); process.exit(1); }
if (a.includes('--out-format')) { console.log(issues); process.exit(1); }
process.exit(0);`);
  put('lint go/a.go', 'package main\n');
  for (const ver of ['v2', 'v1']) {
    process.env.MS_FAKE_GO = ver;
    rows = lintRows(path.join(TMP, 'lint go'), 'golangci-lint');
    check(`golangci-lint ${ver}: finding parsed, temp report deleted`, rows.some((r) => r.id === 'lint.golangci-lint' && /a\.go:7/.test(r.msg)) && !fs.existsSync(path.join(os.tmpdir(), `ms-lint-golangci-lint-${process.pid}.json`)), rows);
  }
  const goLog = fs.readFileSync(log('golangci-lint'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  check('golangci-lint v1 fallback retried once with --out-format', goLog.length === 3 && goLog[2].includes('--out-format'), goLog);
  delete process.env.MS_FAKE_GO;

  // gitleaks: dir + --redact, report deleted, detect fallback
  shim('gitleaks', `${logLine('gitleaks')}
const fs = require('fs');
const a = process.argv.slice(2);
if (a[0] === 'dir' && process.env.MS_FAKE_GL === 'old') { console.error('Error: unknown command "dir" for "gitleaks"'); process.exit(1); }
const i = a.indexOf('--report-path');
fs.writeFileSync(a[i + 1], JSON.stringify([{ RuleID: 'generic-api-key', Description: 'Generic API Key', File: 'a.txt', StartLine: 3, Secret: 'REDACTED' }]));
process.exit(1);`);
  put('lint gl/a.txt', 'key=abc\n');
  fs.rmSync(log('gitleaks'), { force: true });
  rows = lintRows(path.join(TMP, 'lint gl'), 'gitleaks');
  let glLog = fs.readFileSync(log('gitleaks'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  check('gitleaks: uses dir with --redact and finds the leak', rows.some((r) => r.id === 'lint.gitleaks' && r.status === 'FAIL' && /a\.txt:3/.test(r.msg)) && glLog[0][0] === 'dir' && glLog[0].includes('--redact'), [rows, glLog]);
  check('gitleaks: the plaintext report is deleted after the run', !fs.existsSync(path.join(os.tmpdir(), `ms-lint-gitleaks-${process.pid}.json`)));
  process.env.MS_FAKE_GL = 'old';
  fs.rmSync(log('gitleaks'), { force: true });
  rows = lintRows(path.join(TMP, 'lint gl'), 'gitleaks');
  glLog = fs.readFileSync(log('gitleaks'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  check('gitleaks < 8.19: falls back to detect', rows.some((r) => r.id === 'lint.gitleaks' && /a\.txt:3/.test(r.msg)) && glLog.length === 2 && glLog[1][0] === 'detect', glLog);
  delete process.env.MS_FAKE_GL;

  // dotnet-format is never run by default
  shim('dotnet', `${logLine('dotnet')}\nprocess.exit(0);`);
  put('lint cs/a.cs', 'class A {}\n');
  fs.rmSync(log('dotnet'), { force: true });
  rows = lintRows(path.join(TMP, 'lint cs'), undefined);
  check('dotnet-format is opt-in: a default lint run never starts dotnet', !rows.some((r) => r.id === 'lint.dotnet-format') && !fs.existsSync(log('dotnet')), rows);

  // projects below samples/build/tests/out are linted
  put('samples/build/lintproj/a.js', 'var a = 1;\n');
  rows = lintRows(path.join(TMP, 'samples', 'build', 'lintproj'), 'biome');
  check('lint of a project under .../samples/build/ is not skipped', rows.some((r) => r.id === 'lint.biome'), rows);
  rows = lintRows(path.join(TMP, 'samples', 'build', 'lintproj', 'a.js'), 'biome');
  check('lint of an explicit file works', rows.some((r) => r.id === 'lint.biome'), rows);

  // the walk budget belongs to the files a linter can use
  rows = lintRows(big_dir(), 'biome');
  check('lint: thousands of unrelated files do not hide the js file', rows.some((r) => r.id === 'lint.biome'), rows.length);

  // clippy must not write into the project
  const cargo = spawnSync('cargo', ['clippy', '--version'], { encoding: 'utf8' });
  if (cargo.status === 0) {
    const crate = put('lint rs/Cargo.toml', ['[package]', 'name = "fx"', 'version = "0.1.0"', 'edition = "2021"'].join(NL));
    put('lint rs/src/main.rs', ['fn main() {', '    let v: Vec<i32> = Vec::new();', '    if v.len() == 0 {', '        println!("empty");', '    }', '}']);
    const rsDir = path.dirname(crate);
    rows = lintRows(rsDir, 'clippy');
    check('clippy: without Cargo.lock it is SKIPPED and writes nothing', rows.some((r) => r.id === 'lint.clippy' && r.status === 'SKIPPED') && same(fs.readdirSync(rsDir).sort(), ['Cargo.toml', 'src']), [rows, fs.readdirSync(rsDir)]);
    const gen = spawnSync('cargo', ['generate-lockfile', '--offline'], { cwd: rsDir, encoding: 'utf8' });
    const lockBefore = fs.existsSync(path.join(rsDir, 'Cargo.lock')) ? fs.readFileSync(path.join(rsDir, 'Cargo.lock'), 'utf8') : null;
    rows = lintRows(rsDir, 'clippy');
    check('clippy: with Cargo.lock it runs, leaves no target/ and keeps Cargo.lock', gen.status === 0 && rows.some((r) => r.id === 'lint.clippy' && r.status !== 'SKIPPED') && !fs.existsSync(path.join(rsDir, 'target')) && fs.readFileSync(path.join(rsDir, 'Cargo.lock'), 'utf8') === lockBefore, [rows, fs.readdirSync(rsDir)]);
  } else console.log('  SKIP clippy fixture (cargo clippy not installed)');

  // a timed-out linter must not leave its grandchild running
  shim('ms-sleepy', `require('fs').writeFileSync(${JSON.stringify(path.join(bin, 'sleepy.pid'))}, String(process.pid));\nsetTimeout(() => {}, 30000);`);
  put('lint zz/a.zz', 'x\n');
  // Use node.exe directly for the timeout assertion; a .cmd wrapper can outlive cmd.exe on Windows and is covered by the shim argument test above.
  LNT.ADAPTERS.push({ id: 'ms-sleepy', exts: ['.zz'], exe: 'node', install: 'n/a', timeout: 1500, args: () => [path.join(bin, 'ms-sleepy.js'), path.join(TMP, 'lint zz')], parse: () => [] });
  rows = lintRows(path.join(TMP, 'lint zz'), 'ms-sleepy');
  LNT.ADAPTERS.pop();
  const sleepyPid = Number(fs.existsSync(path.join(bin, 'sleepy.pid')) ? fs.readFileSync(path.join(bin, 'sleepy.pid'), 'utf8') : 0);
  let alive = false;
  if (sleepyPid) {
    if (WIN) {
      const probe = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `if (Get-Process -Id ${sleepyPid} -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }`], { encoding: 'utf8', windowsHide: true });
      alive = probe.status === 0;
    } else {
      try { process.kill(sleepyPid, 0); alive = true; } catch (e) { alive = e.code !== 'ESRCH'; }
    }
  }
  if (alive) { try { process.kill(sleepyPid); } catch (e) { console.log(`  note: cleanup kill failed (${e.code})`); } }
  check('timeout: the linter reports "timed out" and its grandchild process is gone', rows.some((r) => r.id === 'lint.ms-sleepy' && /timed out/.test(r.msg)) && sleepyPid > 0 && !alive, { rows, sleepyPid, alive });
  process.env.PATH = ORIG_PATH;
} else console.log('  SKIP shim based lint checks (Windows only)');

/** Directory with 6100 unrelated files plus one js file (created lazily, once). */
function big_dir() {
  const d = path.join(TMP, 'lintbig');
  if (!fs.existsSync(d)) {
    fs.mkdirSync(path.join(d, 'a'), { recursive: true });
    fs.mkdirSync(path.join(d, 'z'), { recursive: true });
    fs.writeFileSync(path.join(d, 'a', 'x.js'), 'var x = 1;\n', 'utf8');
    for (let i = 0; i < 6100; i++) fs.writeFileSync(path.join(d, 'z', `img${i}.txt`), 'x', 'utf8');
  }
  return d;
}

process.env.PATH = ORIG_PATH;
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { console.log(`  note: temp cleanup failed (${e.code}): ${TMP}`); }
console.log(`\nSONUÇ: ${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);

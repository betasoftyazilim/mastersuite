'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const O = require('../lib/orchestration');

const root = path.resolve(__dirname, '../..');
const positive = [
  '/profesyonel',
  'profesyonel',
  'html yapıyı daha profesyonel yapıda yeniden tasarla',
  '/profesyonel index.html açık tema',
  'PROFESYONEL web tasarım yap',
  'premium-web-art-director ile siteyi geliştir',
];
for (const task of positive) {
  const result = O.route({ task });
  assert.equal(result.intent.id, 'premium-web-design', task);
  assert.equal(result.primary, 'html', task);
  assert.ok(result.modules.includes('code/html/premium-web-art-director/SKILL.md'), task);
  for (const module of result.modules) assert.ok(fs.existsSync(path.join(root, 'skills', module)), module);
}
for (const task of ['profesyonel API endpoint tasarla', 'veritabanını profesyonel şekilde düzenle', 'python hata düzelt', 'profesyonel API tasarımı yap', 'profesyonel veritabanı tasarımı yap']) {
  const result = O.route({ task });
  assert.notEqual(result.intent.id, 'premium-web-design', task);
  assert.ok(!result.modules.includes('code/html/premium-web-art-director/SKILL.md'), task);
}
const automatic = [
  'html yapıyı yeniden tasarla',
  'ana sayfayı daha kaliteli tasarla',
  'web sitesi için landing page oluştur',
  'CSS buton tasarımını geliştir',
];
for (const task of automatic) {
  const result = O.route({ task });
  assert.ok(result.modules.includes('code/html/premium-web-art-director/SKILL.md'), task);
}
for (const task of ['WPF ekran tasarımı', 'Android ekran tasarımı', 'API endpoint oluştur', 'HTML sayfasının SEO metasını incele']) {
  const result = O.route({ task });
  assert.ok(!result.modules.includes('code/html/premium-web-art-director/SKILL.md'), task);
}
const commandOutput = execFileSync(process.execPath, [path.join(root, 'tools/route.js'), '--command=/profesyonel'], { encoding: 'utf8' });
assert.ok(commandOutput.includes('module=code/html/premium-web-art-director/SKILL.md'), commandOutput);
console.log('premium routing: 6 explicit + 4 automatic web requests + 9 unrelated requests + command resolution PASS');

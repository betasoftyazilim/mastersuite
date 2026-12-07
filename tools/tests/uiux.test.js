#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { uiux } = require('../uiux.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-uiux-'));
const put = (name, text) => {
  const file = path.join(tmp, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
};

try {
  put('web/bad.html', '<button><svg></svg></button><img src="hero.webp"><input id="email">');
  put('web/site.css', '.card { transition: opacity .2s; }');
  const bad = uiux(path.join(tmp, 'web'));
  assert.ok(bad.rows().some((row) => row.status === 'FAIL' && row.id === 'web-img-alt-1'));
  assert.ok(bad.rows().some((row) => row.status === 'WARN' && row.id === 'web-reduced-motion'));
  assert.ok(bad.rows().some((row) => row.status === 'MANUAL' && row.id === 'visual-device'));

  const goodRoot = path.join(tmp, 'good');
  put('good/xaml/Main.xaml', '<Window><Button Content="Kaydet" AutomationProperties.Name="Kaydet" FocusVisualStyle="{StaticResource Focus}" MinWidth="44" MinHeight="44" /></Window>');
  put('good/mobile/Main.kt', '@Composable fun Screen() { Button(onClick = {}) { Modifier.minimumInteractiveComponentSize(); Text("Kaydet") } }');
  const mixed = uiux(goodRoot);
  assert.strictEqual(mixed.summary().fail, 0);
  assert.ok(mixed.rows().some((row) => row.id === 'xaml-scope'));
  assert.ok(mixed.rows().some((row) => row.id === 'android-scope'));
  console.log('PASS uiux static fixtures');
  console.log(`SONUÇ: 1 geçti, 0 kaldı`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

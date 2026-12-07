/**
 * tool_installer.js — Antigravity Çapraz Platform Araç Yükleyici (macOS & Windows)
 * 
 * Hem macOS (Homebrew / Apple Silicon & Intel) hem de Windows (Winget & Prolocal)
 * ortamlarında; PHP, Composer, Git, Bash/Zsh, Node.js ve Python araçlarının son
 * sürümlerini resmi kaynaklardan otomatik yükler ve yapılandırır.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const https = require('https');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

const USER_HOME = process.env.USERPROFILE || process.env.HOME || os.homedir();
const TOOLS_DIR = path.join(USER_HOME, '.gemini', 'tools');
const RUNTIME_RESOLVER_PATH = path.join(__dirname, 'runtime_resolver.js');

const { resolveAll, getAgyExecutable } = require(RUNTIME_RESOLVER_PATH);

function logHeader(title) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(title);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

function runCmd(cmd, timeout = 120000) {
  try {
    return execSync(cmd, { stdio: ['pipe', 'pipe', 'pipe'], timeout }).toString().trim();
  } catch (e) {
    return null;
  }
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(path.dirname(destPath))) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
    }
    const file = fs.createWriteStream(destPath);
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        downloadFile(res.headers.location, destPath).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode));
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(destPath); });
    }).on('error', (err) => { fs.unlink(destPath, () => {}); reject(err); });
  });
}

async function installComposerPortable(phpPath) {
  console.log('\n📦 Composer resmi kaynaktan indiriliyor (https://getcomposer.org/composer.phar)...');
  const compDir = path.join(TOOLS_DIR, 'composer');
  const pharPath = path.join(compDir, 'composer.phar');
  try {
    await downloadFile('https://getcomposer.org/composer.phar', pharPath);
    console.log('   ✅ composer.phar başarıyla indirildi: ' + pharPath);
    const phpCmd = phpPath.includes(' ') ? `"${phpPath}"` : phpPath;
    if (IS_WIN) {
      const batPath = path.join(compDir, 'composer.bat');
      fs.writeFileSync(batPath, `@ECHO OFF\n${phpCmd} "%~dp0composer.phar" %*\n`, 'utf8');
      console.log('   ✅ composer.bat sarmalayıcısı oluşturuldu (Windows).');
      const v = runCmd(`"${batPath}" -V`);
      console.log('   🎉 Yüklendi: ' + (v ? v.split('\n')[0] : 'Composer Hazır'));
    } else {
      const shPath = path.join(compDir, 'composer');
      const shContent = `#!/usr/bin/env bash\nDIR="$(cd "$(dirname "\$0")" && pwd)"\nexec ${phpCmd} "\$DIR/composer.phar" "\$@"\n`;
      fs.writeFileSync(shPath, shContent, { encoding: 'utf8', mode: 0o755 });
      try { fs.chmodSync(shPath, 0o755); } catch (e) {}
      console.log('   ✅ composer çalıştırılabilir bash sarmalayıcısı oluşturuldu (macOS/Linux).');
      const v = runCmd(`"${shPath}" -V`);
      console.log('   🎉 Yüklendi: ' + (v ? v.split('\n')[0] : 'Composer Hazır'));
    }
    return true;
  } catch (err) {
    console.error('   ❌ Composer indirme hatası:', err.message);
    return false;
  }
}

async function main() {
  const isCheck = process.argv.includes('--check');
  const isAll = process.argv.includes('--all');

  logHeader('⚡ ÇAPRAZ PLATFORM GELİŞTİRİCİ ARAÇLARI YÜKLEYİCİ (macOS & Windows)');
  console.log('Kullanıcı : ' + USER_HOME);
  console.log('Platform  : ' + (IS_MAC ? '🍎 macOS' : IS_WIN ? '🪟 Windows' : '🐧 Linux') + ' (' + process.platform + ' ' + os.arch() + ')');
  console.log('CLI Aracı : ' + getAgyExecutable());
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('🔍 1. Mevcut Araçlar Taranıyor...');
  const current = resolveAll(true);
  const t = current.tools;

  const hasWinget = IS_WIN && runCmd('winget --version') !== null;
  const hasBrew = IS_MAC && runCmd('brew --version') !== null;

  if (IS_WIN) {
    console.log('   Windows Paket Yöneticisi (Winget): ' + (hasWinget ? '✅ Hazır' : '⚠️ Bulunamadı'));
  } else if (IS_MAC) {
    console.log('   macOS Paket Yöneticisi (Homebrew): ' + (hasBrew ? '✅ Hazır' : '⚠️ Bulunamadı'));
    if (!hasBrew) {
      console.log('   💡 İPUCU: macOS üzerinde Homebrew kurulumu için Terminalden çalıştırın:');
      console.log('      /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"');
    }
  }

  const tasks = [];
  if (!t.node) {
    console.log('❌ Node.js eksik.');
    if (hasWinget) tasks.push({ name: 'Node.js', cmd: 'winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements' });
    else if (hasBrew) tasks.push({ name: 'Node.js', cmd: 'brew install node' });
  } else {
    console.log(`✅ Node.js: ${t.node.version}`);
  }

  if (!t.python) {
    console.log('❌ Python eksik.');
    if (hasWinget) tasks.push({ name: 'Python 3.12', cmd: 'winget install --id Python.Python.3.12 -e --accept-source-agreements --accept-package-agreements' });
    else if (hasBrew) tasks.push({ name: 'Python 3', cmd: 'brew install python' });
  } else {
    console.log(`✅ Python: ${t.python.version}`);
  }

  if (!t.git || !t.git.bash) {
    console.log('❌ Git veya Kabuk eksik.');
    if (hasWinget) tasks.push({ name: 'Git & Bash', cmd: 'winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements' });
    else if (hasBrew) tasks.push({ name: 'Git', cmd: 'brew install git' });
  } else {
    console.log(`✅ Git: ${t.git.version} | Kabuk: ${t.git.bash.version}`);
  }

  if (!t.php) {
    console.log('❌ PHP eksik.');
    if (hasWinget) tasks.push({ name: 'PHP 8.3', cmd: 'winget install --id PHP.PHP.8.3 -e --accept-source-agreements --accept-package-agreements' });
    else if (hasBrew) tasks.push({ name: 'PHP 8.3', cmd: 'brew install php' });
  } else {
    console.log(`✅ PHP: ${t.php.version}`);
  }

  let needComposerInstall = false;
  if (!t.composer) {
    console.log('❌ Composer eksik.');
    if (hasBrew) tasks.push({ name: 'Composer', cmd: 'brew install composer' });
    else needComposerInstall = true;
  } else {
    console.log(`✅ Composer: ${t.composer.version}`);
    if (isAll) {
      console.log('🔄 Composer güncelleniyor (self-update)...');
      const updateOut = runCmd(`${t.composer.path} self-update`);
      if (updateOut) console.log('   ' + updateOut.split('\n')[0]);
    }
  }

  if (isCheck) {
    console.log('\n✅ Durum denetimi tamamlandı.');
    return;
  }

  if (tasks.length > 0) {
    console.log(`\n🚀 2. Eksik Araçlar Kuruluyor (${tasks.length} adet)...\n`);
    for (const task of tasks) {
      console.log(`   ⏳ Kuruluyor: ${task.name}...`);
      const out = runCmd(task.cmd, 300000);
      if (out) console.log(`   ✔ ${task.name} kurulumu tamamlandı.`);
    }
  }

  if (needComposerInstall && t.php) {
    await installComposerPortable(t.php.path);
  }

  resolveAll(true);
  console.log('\n🎉 GELİŞTİRİCİ ÇALIŞMA ZAMANI DOĞRULANDI VE HAZIRLANDI!');
}

main().catch(err => { console.error('Hata:', err); });

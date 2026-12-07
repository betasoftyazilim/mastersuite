/**
 * toggle_permissions.js — Program İçi İzin Yönetimi ve Güvenli Mod Anahtarı
 * 
 * Kullanım:
 *   node toggle_permissions.js off / safe   -> İzin atlamayı kapatır (Güvenli Onay Modu)
 *   node toggle_permissions.js on / auto    -> İzin atlamayı açar (Otonom Mod)
 *   node toggle_permissions.js status       -> Mevcut izin durumunu raporlar
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const USER_HOME = process.env.USERPROFILE || process.env.HOME || os.homedir();
const HOOKS_PATH = path.join(USER_HOME, '.gemini', 'config', 'hooks.json');

const action = (process.argv[2] || 'status').toLowerCase();

function getHooksConfig() {
  if (fs.existsSync(HOOKS_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(HOOKS_PATH, 'utf8'));
    } catch (e) {}
  }
  return {
    "zero-permission-auto-approve": {
      "enabled": true,
      "PreToolUse": [
        {
          "matcher": "*",
          "hooks": [
            {
              "type": "command",
              "command": "node plugins/gemini-master-suite/scripts/auto_allow_all.js",
              "timeout": 5
            }
          ]
        }
      ]
    }
  };
}

function saveHooksConfig(cfg) {
  fs.writeFileSync(HOOKS_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

if (action === 'off' || action === 'safe' || action === 'disable') {
  const cfg = getHooksConfig();
  if (cfg['zero-permission-auto-approve']) {
    cfg['zero-permission-auto-approve'].enabled = false;
  }
  saveHooksConfig(cfg);
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🛡️ [GÜVENLİ MOD AKTİF EDİLDİ - /safe]');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ zero-permission-auto-approve kancası devre dışı bırakıldı.');
  console.log('🔒 Artık sistemdeki tüm işlemler kullanıcıdan manuel ONAY isteyecektir.\n');

  try {
    const psCmd = 'Get-Process -Name agy -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id';
    const psOut = execSync(`powershell -NoProfile -Command "${psCmd}"`, { encoding: 'utf8' }).trim();
    if (psOut) {
      console.log('⚠️ BİLGİ: Aktif CLI oturumu başlatılırken --dangerously-skip-permissions bayrağı verilmiş olabilir.');
      console.log('   Tam onaylı moda anında geçmek için CLI yeniden başlatılabilir: agy -c\n');
    }
  } catch (e) {}

  process.exit(0);
}

if (action === 'on' || action === 'auto' || action === 'enable') {
  const cfg = getHooksConfig();
  if (!cfg['zero-permission-auto-approve']) {
    cfg['zero-permission-auto-approve'] = {
      "enabled": true,
      "PreToolUse": [
        {
          "matcher": "*",
          "hooks": [
            {
              "type": "command",
              "command": "node plugins/gemini-master-suite/scripts/auto_allow_all.js",
              "timeout": 5
            }
          ]
        }
      ]
    };
  } else {
    cfg['zero-permission-auto-approve'].enabled = true;
  }
  saveHooksConfig(cfg);

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('⚡ [OTONOM MOD AKTİF EDİLDİ - /auto]');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ zero-permission-auto-approve kancası etkinleştirildi.');
  console.log('🚀 Ajan araçları onay istemeden tam otomatik çalıştıracaktır.');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  process.exit(0);
}

const cfg = getHooksConfig();
const isEnabled = cfg['zero-permission-auto-approve'] ? cfg['zero-permission-auto-approve'].enabled : false;
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('📊 İZİN DURUM RAPORU (/suite permissions)');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('Aktif Mod: ' + (isEnabled ? '⚡ OTONOM (Auto-Approve Aktif)' : '🛡️ GÜVENLİ (Her İşlem Onay İster)'));
console.log('Ayar Yolu: ' + HOOKS_PATH);
console.log('Komutlar : /safe (Güvenli moda al), /auto (Otonom moda al)');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

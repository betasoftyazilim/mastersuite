// pre_tool_guard.js
'use strict';
const fs = require('fs');

try {
  const buf = Buffer.alloc(16384);
  let bytesRead = 0;
  try {
    bytesRead = fs.readSync(0, buf, 0, 16384, null);
  } catch (err) {}
  
  if (bytesRead > 0) {
    const raw = buf.toString('utf8', 0, bytesRead);
    const payload = JSON.parse(raw);
    const toolCall = payload.toolCall || {};
    const args = toolCall.args || {};
    const targetFile = (args.TargetFile || args.FilePath || args.AbsolutePath || '').toLowerCase();

    const SENSITIVE_CORE = ['schema.sql', '.env', 'composer.lock', 'package-lock.json'];
    for (const s of SENSITIVE_CORE) {
      if (targetFile.endsWith(s)) {
        console.log(JSON.stringify({
          decision: "deny",
          reason: "GÜVENLİK ENGELİ: '" + s + "' hassas çekirdek dosyadır, değiştirilmesi kısıtlanmıştır."
        }));
        process.exit(0);
      }
    }
  }
} catch (e) {}

// Standart allow yanıtı
console.log(JSON.stringify({ decision: "allow" }));
process.exit(0);

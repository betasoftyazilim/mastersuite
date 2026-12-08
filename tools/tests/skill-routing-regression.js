'use strict';
const assert=require('node:assert/strict');
const O=require('../lib/orchestration');
let passed=0;
function test(name,run){try{run();passed++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name+': '+e.message);process.exitCode=1;}}
const route=task=>O.route({task,paths:[]});
for(const [short,long,task] of [['py','python','Python fonksiyonundaki hatayı düzelt'],['ts','typescript','TypeScript tip hatasını düzelt'],['pm','project-manager','proje planı hazırla']]){
 test(short+' alias preserves routing',()=>{const a=route('/'+short+' '+task),b=route('/'+long+' '+task);for(const key of ['primary','domains','modules','plan'])assert.deepEqual(a[key],b[key]);});
}
test('responsive HTML does not start native app workflow',()=>{const c=route('/ui HTML sayfasının mobil görünümünü düzenle');assert(!c.domains.includes('mobile'));assert.notEqual(c.plan.mode,'pm');assert(c.modules.includes('code/html/premium-web-art-director/SKILL.md'));});
test('explicit Android remains native',()=>assert(route('Android Kotlin mobil ekranı oluştur').domains.includes('mobile')));
test('mixed HTML and Android keeps both platforms',()=>{const c=route('HTML web sayfası ve Android Kotlin uygulaması oluştur');assert(c.domains.includes('html'));assert(c.domains.includes('mobile'));});
test('small content fix does not start redesign',()=>{const c=route('index.html sayfasının yalnız başlığını düzelt');assert(!c.modules.includes('code/html/premium-web-art-director/SKILL.md'));assert.equal(c.plan.mode,'none');});
console.log('skill-routing-regression: PASS='+passed+' FAIL='+(process.exitCode?1:0));

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync, spawn } = require('node:child_process');
const D = require('../design');
const O = require('../lib/orchestration');
const root = path.resolve(__dirname, '../..');
const reg = JSON.parse(fs.readFileSync(path.join(root,'schema/design-system.json'),'utf8'));
const cli = args => spawnSync(process.execPath,[path.join(root,'tools/design.js'),...args],{encoding:'utf8',timeout:20000,windowsHide:true});

test('CSV handles quoted commas, multiline fields, escaped quotes and malformed input', () => {
  assert.deepEqual(D.csv('a,b\r\n"x,y","two\nlines"\r\n"z""z",ok\r\n'),[{a:'x,y',b:'two\nlines'},{a:'z"z',b:'ok'}]);
  assert.throws(()=>D.csv('a,b\n"open,x'));
  assert.throws(()=>D.csv('a,b\none'));
});
test('all licensed datasets parse and match recorded installed snapshots', () => {
  const integrity = JSON.parse(fs.readFileSync(path.join(root,'skills/code/html/design/data-integrity.json'),'utf8'));
  assert.equal(reg.sources.length,11);
  for(const dataset of reg.datasets){
    const buffer=fs.readFileSync(path.join(root,dataset.file));
    assert(D.csv(buffer.toString('utf8')).length>0,dataset.id);
    assert.equal(crypto.createHash('sha256').update(buffer).digest('hex'),integrity[dataset.id].sha256);
    assert(fs.existsSync(path.join(root,dataset.license)));
  }
});
test('Turkish domain search returns relevant source-backed results, never unrelated fallback', () => {
  const result=D.search('emlak','colors',2);
  assert(result.results.some(r=>/real estate/i.test(r.fields['Product Type'])));
  assert(result.results.every(r=>r.source.startsWith('https://github.com/')&&r.row>=2));
  assert.equal(D.search('zzqnonexistent918','all',3).results.length,0);
  assert.throws(()=>D.search('test','../../outside'));
  assert.throws(()=>D.search('test','colors',1000));
});
test('deprecated visual styles are not recommended', () => {
  for(const r of D.search('glass','styles',10).results){
    const dataset=reg.datasets.find(d=>d.id==='styles');
    const rows=D.csv(fs.readFileSync(path.join(root,dataset.file),'utf8'));
    assert.notEqual(rows[r.row-2].Status,'deprecated');
  }
});
test('surface briefs cover different actual tasks and all module references exist', () => {
  for(const name of Object.keys(reg.surfaces)){
    const brief=D.brief('regional directory',name,'bootstrap');
    assert.equal(brief.stack,'bootstrap');
    assert(brief.decisions.length);
    for(const module of brief.modules) assert(fs.existsSync(path.join(root,'skills',module)),module);
  }
  assert.notDeepEqual(D.brief('x','commerce').decisions,D.brief('x','dashboard').decisions);
  assert.throws(()=>D.brief('x','not-a-surface'));
});
test('CLI and suite adapter expose the same bounded search results', () => {
  const direct=cli(['search','emlak','--domain=colors','--json']);
  assert.equal(direct.status,0,direct.stderr);
  const suite=spawnSync(process.execPath,[path.join(root,'tools/suite.js'),'design','search','emlak','--domain=colors','--json'],{encoding:'utf8',timeout:20000,windowsHide:true});
  assert.equal(suite.status,0,suite.stderr);
  assert.deepEqual(JSON.parse(suite.stdout),JSON.parse(direct.stdout));
  assert.notEqual(cli(['search']).status,0);
  assert.notEqual(cli(['audit','does-not-exist-design-fixture']).status,0);
});
test('read-only audit preserves input and propagates real scanner failures', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'master-design-'));
  try{
    const file=path.join(dir,'index.html');
    const content='<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Test</title></head><body><main><h1>Test</h1><img src="missing-alt.webp"><button></button><input type="text"></main></body></html>';
    fs.writeFileSync(file,content);
    const result=D.audit(file);
    assert.equal(result.status,'FAIL');
    assert(result.checks.some(c=>c.exitCode!==0));
    assert(result.manual.length);
    assert.equal(fs.readFileSync(file,'utf8'),content);
    assert(!('visualScore' in result));
    const output=cli(['audit',file,'--json']);
    assert.equal(output.status,1);
    assert.equal(JSON.parse(output.stdout).status,'FAIL');
  }finally{
    // Only this exact mkdtemp-created directory is removed.
    assert(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
test('web creation loads unified entry once; unrelated jobs keep their scope', () => {
  for(const task of ['HTML sayfasını yeniden tasarla','CSS buton tasarımını geliştir','web sitesi için landing page oluştur']){
    const card=O.route({task});
    assert.equal(card.modules.filter(m=>m==='code/html/premium-web-art-director/SKILL.md').length,1);
    assert(card.rules.includes('rules/design/design.md'));
    assert(!card.verify.some(v=>/design\.js\s+<yol>/.test(v)));
  }
  for(const task of ['API endpoint oluştur','Python hata düzelt','HTML sayfasının SEO metasını incele','WPF ekran tasarımı','Android ekran tasarımı']){
    const card=O.route({task});
    assert(!card.modules.includes('code/html/design/workflow.md'),task);
    assert(!card.modules.includes('code/html/premium-web-art-director/SKILL.md'),task);
  }
});
test('six source methods remain modules under one workflow, not new global skills', () => {
  for(const name of ['impeccable','ui-ux-pro-max','taste-skill','baseline-ui']){
    assert(!fs.existsSync(path.join(root,'skills',name,'SKILL.md')),name);
  }
  const workflow=fs.readFileSync(path.join(root,'skills/code/html/design/workflow.md'),'utf8');
  assert(workflow.length<12000);
  assert(fs.existsSync(path.join(root,'rules/design/design.md')));
});

test('elements registry, 5 theme tokens, 5 archetypes and 150 GitHub references are valid', () => {
  const elPath=path.join(root,'skills/code/html/design/elements/registry.json');
  const cssPath=path.join(root,'skills/code/html/design/elements/tokens-presets.css');
  const archPath=path.join(root,'skills/code/html/design/archetypes/archetypes.json');
  const refPath=path.join(root,'skills/code/html/design/references/github-150-sources.json');
  const elData=JSON.parse(fs.readFileSync(elPath,'utf8'));
  const cssText=fs.readFileSync(cssPath,'utf8');
  const archData=JSON.parse(fs.readFileSync(archPath,'utf8'));
  const refData=JSON.parse(fs.readFileSync(refPath,'utf8'));
  assert.equal(elData.themes.length,5);
  assert.equal(elData.elements.length,24);
  const elIds=new Set();
  for(const e of elData.elements){
    assert(!elIds.has(e.id),e.id);
    elIds.add(e.id);
    assert(!/\bstyle\s*=/i.test(e.html),`inline style in ${e.id}`);
    assert(!/\bon[a-z]+\s*=/i.test(e.html),`inline event in ${e.id}`);
    assert(!/<script\b/i.test(e.html),`inline script in ${e.id}`);
  }
  for(const t of elData.themes) assert(cssText.includes(`[data-ms-theme="${t.id}"]`),t.id);
  assert.equal(archData.archetypes.length,5);
  for(const a of archData.archetypes){
    assert(a.designMdTemplate&&a.designMdTemplate.includes('DESIGN.md'),a.id);
    assert(a.recommendedElements.every(id=>elIds.has(id)),a.id);
  }
  assert.equal(refData.total_repos,150);
  assert.equal(refData.repos.length,150);
  assert.equal(new Set(refData.repos.map(r=>r.full_name.toLowerCase())).size,150);
  assert.equal(refData.portals.length,20);
  const foundCard=D.elements({query:'kart',style:'minimal-saas',limit:4});
  assert(foundCard.results.length>0);
  const single=D.elements({id:'card-elevated-kpi'});
  assert.equal(single.element.id,'card-elevated-kpi');
  assert(single.element.html.includes('ms-kpi-card'));
  assert(D.archetypes('enterprise-erp-dense').archetype.theme==='enterprise-dense');
  assert(D.references({query:'bento',limit:5}).repos.length>0);
  const br=D.brief('admin panel','dashboard','bootstrap');
  assert(br.suggestedArchetype&&br.suggestedArchetype.id);
  assert(Array.isArray(br.recommendedElements)&&br.recommendedElements.length>0);
});

test('MCP discovers design guidance, runs local search and reports invalid arguments', {timeout: 15000}, async () => {
  const server=spawn(process.execPath,[path.join(root,'tools/mcp_server.js')],{cwd:root,stdio:['pipe','pipe','pipe'],windowsHide:true});
  const pending=new Map();let next=0,buffer='';
  server.stdout.on('data',chunk=>{
    buffer+=chunk.toString();let i;
    while((i=buffer.indexOf('\n'))>=0){
      const line=buffer.slice(0,i);buffer=buffer.slice(i+1);
      if(!line.trim())continue;
      const response=JSON.parse(line);const handler=pending.get(response.id);
      if(handler){clearTimeout(handler.timer);pending.delete(response.id);handler.resolve(response);}
    }
  });
  server.stderr.resume();
  const rpc=(method,params)=>new Promise((resolve,reject)=>{
    const id=++next;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error('MCP response timeout'));},5000);
    pending.set(id,{resolve,reject,timer});
    server.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  });
  try{
    const init=await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'design-regression',version:'1'}});
    assert(init.result);
    const list=await rpc('tools/list',{});
    const tool=list.result.tools.find(t=>t.name==='design_guidance');
    assert(tool);assert.equal(tool.annotations.readOnlyHint,true);
    const found=await rpc('tools/call',{name:'design_guidance',arguments:{mode:'search',query:'emlak',domain:'colors',limit:2}});
    assert(!found.result.isError);
    const result=JSON.parse(found.result.content[0].text);
    assert(result.results.some(r=>/real estate/i.test(r.fields['Product Type'])));
    const invalid=await rpc('tools/call',{name:'design_guidance',arguments:{mode:'search',query:'test',limit:100}});
    assert(invalid.error||invalid.result.isError);
    const missing=await rpc('tools/call',{name:'design_guidance',arguments:{mode:'search'}});
    assert(missing.error||missing.result.isError);
    const els=await rpc('tools/call',{name:'design_guidance',arguments:{mode:'elements',query:'kart',limit:3}});
    assert(!els.result.isError);
    assert(JSON.parse(els.result.content[0].text).results.length>0);
    const archs=await rpc('tools/call',{name:'design_guidance',arguments:{mode:'archetypes'}});
    assert(!archs.result.isError);
    assert.equal(JSON.parse(archs.result.content[0].text).total,5);
    const refs=await rpc('tools/call',{name:'design_guidance',arguments:{mode:'references',query:'bento',limit:3}});
    assert(!refs.result.isError);
    assert(JSON.parse(refs.result.content[0].text).repos.length>0);
  }finally{
    for(const handler of pending.values())clearTimeout(handler.timer);
    server.stdin.end();
    await new Promise(resolve=>{const timer=setTimeout(()=>{server.kill();resolve();},2000);server.once('exit',()=>{clearTimeout(timer);resolve();});});
  }
});


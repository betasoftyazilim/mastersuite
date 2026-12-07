#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
let checks=0, failures=0;
const check=(ok,label)=>{checks++;if(!ok){failures++;console.error('FAIL '+label);}};
const aliasMap={py:'python',ts:'typescript',pm:'project-manager',ui:'html'};
for(const [alias,target] of Object.entries(aliasMap)){
 const file=path.join(root,'skills',alias,'SKILL.md');
 const text=fs.readFileSync(file,'utf8');
 const front=text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
 const canonical=front&&front[1].match(/^\s+canonical_skill:\s*([a-z0-9-]+)\s*$/m);
 check(!!canonical&&canonical[1]===target,'canonical alias '+alias);
 check(fs.existsSync(path.join(root,'skills',target,'SKILL.md')),'target exists '+target);
 const body=front?text.slice(front[0].length):text;
 check(body.includes('../'+target+'/SKILL.md'),'relative link '+alias);
 check(!/^## /m.test(body)&&!/^[-*] /m.test(body),'no copied workflow '+alias);
}
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
 const file=path.join(dir,entry.name);
 if(entry.isDirectory())walk(file);
 else if(entry.name==='SKILL.md'){
  const text=fs.readFileSync(file,'utf8');
  const description=(text.match(/^description:\s*(.+)$/m)||[])[1]||'';
  check(!/zero[- ]flaw|zero[- ]error|18[ -]motor|18[ -]engine|guaranteed|kusursuz|hatasız/i.test(description),'evidence-neutral description '+path.relative(root,file));
 }
}}
walk(path.join(root,'skills'));
console.log('skill-quality: checks='+checks+' FAIL='+failures);
process.exitCode=failures?1:0;

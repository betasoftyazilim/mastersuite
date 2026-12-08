#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency OpenAPI 3.x Breaking-Change Diff checker.
 * Detects removed paths/methods, removed 2xx response properties, new required request params/fields, and type changes.
 * Usage: node tools/openapi_diff.js <old.json> <new.json> [--json]
 * Exit: 0 = no breaking changes, 1 = breaking changes found, 2 = usage error.
 */

const fs = require('fs');

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}

function getJsonSchema(content) {
  if (!content || typeof content !== 'object') return null;
  const media = content['application/json'] || Object.values(content)[0];
  return media && media.schema ? media.schema : null;
}

function diffOpenApi(oldSpec, newSpec) {
  const breaking = [];
  const oldPaths = oldSpec.paths || {};
  const newPaths = newSpec.paths || {};
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

  for (const [p, oldItem] of Object.entries(oldPaths)) {
    const newItem = newPaths[p];
    if (!newItem) {
      breaking.push({ kind: 'path_removed', target: p, message: `Endpoint silindi: ${p}` });
      continue;
    }
    for (const m of methods) {
      const oldOp = oldItem[m];
      if (!oldOp) continue;
      const newOp = newItem[m];
      const tag = `${m.toUpperCase()} ${p}`;
      if (!newOp) {
        breaking.push({ kind: 'method_removed', target: tag, message: `HTTP metodu silindi: ${tag}` });
        continue;
      }
      // New required query/path/header parameters
      const oldParams = new Set((oldOp.parameters || []).map((x) => `${x.in}:${x.name}`));
      for (const np of (newOp.parameters || [])) {
        const key = `${np.in}:${np.name}`;
        if (np.required && !oldParams.has(key)) {
          breaking.push({ kind: 'required_param_added', target: `${tag} (${key})`, message: `Yeni zorunlu parametre eklendi: ${key}` });
        }
      }
      // Request body: new required fields
      const oldReqSchema = getJsonSchema(oldOp.requestBody && oldOp.requestBody.content);
      const newReqSchema = getJsonSchema(newOp.requestBody && newOp.requestBody.content);
      if (oldReqSchema && newReqSchema) {
        const oldReqSet = new Set(oldReqSchema.required || []);
        for (const reqField of (newReqSchema.required || [])) {
          if (!oldReqSet.has(reqField)) {
            breaking.push({ kind: 'required_body_field_added', target: `${tag} body.${reqField}`, message: `İstek gövdesine yeni zorunlu alan eklendi: ${reqField}` });
          }
        }
      }
      // 2xx response: removed properties or changed property types
      for (const code of Object.keys(oldOp.responses || {})) {
        if (!/^2\d\d$/.test(code)) continue;
        const oldRes = getJsonSchema(oldOp.responses[code] && oldOp.responses[code].content);
        const newRes = getJsonSchema(newOp.responses && newOp.responses[code] && newOp.responses[code].content);
        if (!oldRes || !oldRes.properties) continue;
        if (!newRes || !newRes.properties) {
          breaking.push({ kind: 'response_schema_removed', target: `${tag} [${code}]`, message: `Yanıt şeması kaldırıldı: ${tag} [${code}]` });
          continue;
        }
        for (const [prop, oldDef] of Object.entries(oldRes.properties)) {
          const newDef = newRes.properties[prop];
          if (!newDef) {
            breaking.push({ kind: 'response_field_removed', target: `${tag} [${code}].${prop}`, message: `Yanıt alanı silindi: ${prop}` });
          } else if (oldDef.type && newDef.type && oldDef.type !== newDef.type) {
            breaking.push({ kind: 'response_type_changed', target: `${tag} [${code}].${prop}`, message: `Alan tipi değişti: ${prop} (${oldDef.type} -> ${newDef.type})` });
          }
        }
      }
    }
  }
  return breaking;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const files = args.filter((a) => !a.startsWith('-'));
  if (files.length < 2) {
    console.error('Usage: node tools/openapi_diff.js <old.json> <new.json> [--json]');
    process.exit(2);
  }
  const breaking = diffOpenApi(readJson(files[0]), readJson(files[1]));
  if (asJson) {
    console.log(JSON.stringify({ breakingCount: breaking.length, status: breaking.length ? 'FAIL' : 'PASS', breaking }, null, 2));
  } else {
    for (const b of breaking) console.log(`  [BREAKING] ${b.target}: ${b.message}`);
    console.log(`openapi_diff: breaking=${breaking.length} (${breaking.length ? 'FAIL' : 'PASS'})`);
  }
  process.exit(breaking.length ? 1 : 0);
}

module.exports = { diffOpenApi };

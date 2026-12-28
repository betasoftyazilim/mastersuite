#!/usr/bin/env node
'use strict';

/**
 * Closed-Loop Autonomous Brain Dispatcher (tools/brain/dispatch.js).
 * Single entrypoint running M0..M6 + Runtime Verify Matrix + ROI + Schema Feed freshness.
 * Zero LLM tokens, UTF-8 without BOM.
 *
 * Usage: node tools/brain/dispatch.js "<task>" [--paths=a,b] [--project=<dir>] [--tool-calls=N] [--json]
 */

const command = require('../brain_command');
const verifyMatrix = require('./m2-hook-arch/verify_matrix');
const roiReport = require('./m6-observability/roi_report');

function parseFlags(argv) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
      else if (['paths', 'project', 'context-pct', 'tool-calls'].includes(a.slice(2)) && argv[i + 1] && !argv[i + 1].startsWith('--')) {
        f[a.slice(2)] = argv[++i];
      } else f[a.slice(2)] = true;
    } else f._.push(a);
  }
  return f;
}

function dispatch({ task = '', paths = [], projectDir = null, contextPct = null, toolCalls = null, autoApprove = false } = {}) {
  const pipe = command.runPipeline({ task, paths, projectDir, contextPct, toolCalls, autoApprove });
  const matrix = verifyMatrix.buildVerifyMatrix({ domains: pipe.route.domains, paths });
  const roi = roiReport.computeRoi(projectDir);

  const recommendedModel = pipe.tokenBudget.recommendedModel || (pipe.tokenBudget.tier === 'deep' ? 'pro' : 'flash');
  const nextCommand = pipe.decision === 'ask-discovery'
    ? 'node tools/brain/m4-evolve/project_bootstrap.js --name="<Proje>" --project=<dir>'
    : pipe.tokenBudget.handoff
      ? `node tools/brain_handoff.js --open --model=${recommendedModel}`
      : null;

  return {
    ...pipe,
    autonomous: true,
    recommendedModel,
    outputBudgetChars: pipe.tokenBudget.outputBudgetChars,
    verifyMatrix: matrix,
    roi,
    nextCommand,
  };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const task = args._.join(' ');
  const paths = args.paths ? String(args.paths).split(',').filter(Boolean) : [];
  const contextPct = args['context-pct'] !== undefined ? Number(args['context-pct']) : null;
  const toolCalls = args['tool-calls'] !== undefined ? Number(args['tool-calls']) : null;
  const res = dispatch({ task, paths, projectDir: args.project || null, contextPct, toolCalls, autoApprove: Boolean(args['auto-approve']) });

  if (args.json) {
    console.log(JSON.stringify(res, null, 2));
    if (res.decision.startsWith('blocked-')) process.exit(2);
    return;
  }
  console.log(`BRAIN_DISPATCH [0->6] decision=${res.decision} model=${res.recommendedModel} outCap=${res.outputBudgetChars}`);
  for (const s of res.stages) console.log(`  [M${s.motor} ${s.name}] (${s.status}) ${s.summary}`);
  if (res.verifyMatrix.length) console.log(`  Doğrulama Matrisi: ${res.verifyMatrix.map((v) => v.domain).join(', ')}`);
  if (res.nextCommand) console.log(`  Önerilen Komut: ${res.nextCommand}`);
  for (const a of res.nextActions) console.log(`  → ${a}`);
  if (res.decision.startsWith('blocked-')) process.exit(2);
}

if (require.main === module) main();

module.exports = { dispatch };

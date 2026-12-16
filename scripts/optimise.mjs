#!/usr/bin/env node
/** Customer intelligence commands; no licence key is involved. */
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseIntelligenceLessons } from '../analytics/intelligence-store.mjs';
import { resetRoutineCircuitBreaker } from '../analytics/circuit-breakers.mjs';
import { evaluateCustomerIntelligence, loadCustomerIntelligence, registerIntelligenceStrategy, registerIntelligenceTrial, proposeIntelligenceAdjustment, overrideIntelligenceStrategy, allocateIntelligenceCapacity } from '../analytics/intelligence.mjs';
import { createExperiment, evaluateExperiment, loadExperiments, rebalancePortfolioAllocation, startExperiment } from '../analytics/experiments.mjs';

export function runOptimiseCommand(argv = process.argv.slice(2)) {
  const command = argv[0] ?? 'show';
  const projectIndex = argv.indexOf('--project');
  const project = resolve(projectIndex < 0 ? process.cwd() : argv[projectIndex + 1]);
  const fileIndex = argv.indexOf('--file');
  const input = () => {
    if (fileIndex < 0 || !argv[fileIndex + 1]) throw Error('Supply --file with a JSON document');
    return JSON.parse(readFileSync(resolve(argv[fileIndex + 1]), 'utf8'));
  };
  if (process.env.LUROS_UNATTENDED_RUN && ['strategy', 'trial', 'override', 'propose', 'resume', 'experiment-create', 'experiment-start', 'experiment-evaluate', 'rebalance'].includes(command)) throw Error('This command requires customer review');
  let result;
  if (command === 'validate-lessons') {
    if (fileIndex < 0) throw Error('Supply --file lessons.jsonl');
    result = { lessons: parseIntelligenceLessons(readFileSync(resolve(argv[fileIndex + 1]), 'utf8')).length, valid: true };
  }
  else if (command === 'resume') result = resetRoutineCircuitBreaker(project, input());
  else if (command === 'evaluate') result = evaluateCustomerIntelligence(project);
  else if (command === 'strategy') result = registerIntelligenceStrategy(project, input());
  else if (command === 'trial') result = registerIntelligenceTrial(project, input());
  else if (command === 'propose') result = proposeIntelligenceAdjustment(project, input());
  else if (command === 'override') result = overrideIntelligenceStrategy(project, argv[1], input());
  else if (command === 'experiment-list') result = loadExperiments(project);
  else if (command === 'experiment-create') result = createExperiment(project, input());
  else if (command === 'experiment-start') result = startExperiment(project, argv[1]);
  else if (command === 'experiment-evaluate') result = evaluateExperiment(project, argv[1], input());
  else if (command === 'rebalance') result = rebalancePortfolioAllocation(input());
  else if (command === 'show') {
    const state = loadCustomerIntelligence(project);
    result = { state, capacity: allocateIntelligenceCapacity(state), experiments: loadExperiments(project).experiments };
  } else throw Error('Use optimise show|strategy|trial|evaluate|propose|override|resume|experiment-list|experiment-create|experiment-start|experiment-evaluate|rebalance [id] --project PATH --file JSON');
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { console.log(JSON.stringify(runOptimiseCommand(), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

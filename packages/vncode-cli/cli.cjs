#!/usr/bin/env node
const { parseArgs } = require('node:util');
const { inspectScene } = require('./inspect.cjs');

const usage = 'Usage: vncode scene inspect <name> [--project <directory>] [--json]';

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string', default: '.' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(usage);
  if (positionals.length !== 3 || positionals[0] !== 'scene' || positionals[1] !== 'inspect') {
    throw new Error(usage);
  }
  const result = await inspectScene(values.project, positionals[2]);
  if (values.json) return console.log(JSON.stringify(result, null, 2));
  console.log(result.file);
  for (const event of result.events) {
    const description = event.kind === 'dialogue'
      ? [event.speaker, event.text].filter(Boolean).join(': ')
      : event.command + ' ' + (event.target ?? '(clear)');
    console.log(event.line + '\t' + description);
  }
}

main().catch(error => {
  console.error('vncode: ' + error.message);
  process.exitCode = 1;
});

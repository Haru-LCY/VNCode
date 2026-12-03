#!/usr/bin/env node
const { parseArgs } = require('node:util');
const { text } = require('node:stream/consumers');
const fs = require('node:fs/promises');
const path = require('node:path');
const { inspectScene } = require('./inspect.cjs');
const { listScenes, init, importAsset, writeScene } = require('./project.cjs');
const { validate } = require('./validate.cjs');
const { terre } = require('./terre.cjs');

const usage = [
  'Usage: vncode <command> [--project <directory>] [--json]',
  '  init <directory> [--name <title>]',
  '  scene list | scene inspect <name> | scene write <name> --from <file|->',
  '  asset import <background|figure|bgm|vocal|video|tex> <source> [--name <destination>]',
  '  validate | preview [--port <number>] | build web --out <directory>',
  '  terre list | terre describe <operationId> | terre call <operationId>',
  '    [--server <Terre URL>] [--params <JSON>] [--body <JSON>] [--upload <file> ...]',
  '  live list | live send <request> [--body <JSON>] | live wait <event>',
  '    [--server <Terre URL>] [--launch <dedicated-preview-id>]',
].join('\n');

async function main() {
  const { positionals: args, values: v } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string', default: '.' }, name: { type: 'string' },
      from: { type: 'string' }, out: { type: 'string' }, port: { type: 'string' },
      server: { type: 'string', default: 'http://localhost:3001' },
      params: { type: 'string' }, body: { type: 'string' }, upload: { type: 'string', multiple: true },
      launch: { type: 'string' },
      json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (v.help) return console.log(usage);
  const [group, action, name, source] = args;
  let result;
  if (group === 'init' && args.length === 2) {
    result = await init(action, v.name ?? path.basename(path.resolve(action)));
  } else if (group === 'scene' && action === 'inspect' && args.length === 3) {
    result = await inspectScene(v.project, name);
    if (!v.json) {
      console.log(result.file);
      for (const event of result.events) {
        const description = event.kind === 'dialogue'
          ? [event.speaker, event.text].filter(Boolean).join(': ')
          : event.command + ' ' + (event.target ?? '(clear)');
        console.log(event.line + '\t' + description);
      }
      return;
    }
  } else if (group === 'scene' && action === 'list' && args.length === 2) {
    result = await listScenes(v.project);
  } else if (group === 'scene' && action === 'write' && args.length === 3 && v.from) {
    const script = v.from === '-' ? await text(process.stdin) : await fs.readFile(v.from, 'utf8');
    result = await writeScene(v.project, name, script);
  } else if (group === 'asset' && action === 'import' && args.length === 4) {
    result = await importAsset(v.project, name, source, v.name);
  } else if (group === 'validate' && args.length === 1) {
    result = await validate(v.project);
    if (!result.ok) process.exitCode = 1;
  } else if (group === 'preview' && args.length === 1) {
    result = await require('./web.cjs').preview(v.project, Number(v.port ?? 0));
    if (!v.json) return console.log(result.url);
  } else if (group === 'build' && action === 'web' && args.length === 2 && v.out) {
    result = await require('./web.cjs').build(v.project, v.out);
  } else if (group === 'terre' && ((action === 'list' && args.length === 2) ||
      (['call', 'describe'].includes(action) && args.length === 3))) {
    result = await terre(action, name, v);
  } else if (group === 'live' && ((action === 'list' && args.length === 2) ||
      (['send', 'wait'].includes(action) && args.length === 3))) {
    result = await require('./live.cjs').live(action, name, v);
  } else throw new Error(usage);
  console.log(JSON.stringify(result, null, v.json ? undefined : 2));
}

main().catch(error => {
  console.error('vncode: ' + error.message);
  process.exitCode = 1;
});

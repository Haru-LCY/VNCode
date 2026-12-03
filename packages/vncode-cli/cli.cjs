#!/usr/bin/env node
const { parseArgs } = require('node:util');
const { text } = require('node:stream/consumers');
const fs = require('node:fs/promises');
const path = require('node:path');
const { inspectScene, parseScene, commandNames } = require('./inspect.cjs');
const { listScenes, init, importAsset, writeScene, sceneFile } = require('./project.cjs');
const { readDocument, writeDocument, indexAnimations } = require('./documents.cjs');
const { validate } = require('./validate.cjs');
const { terre, buildPlatform } = require('./terre.cjs');

const usage = [
  'Usage: vncode <command> [--project <directory>] [--json]',
  '  init <directory> [--name <title>]',
  '  scene list | scene commands | scene parse <name> | scene inspect <name> | scene read <name> | scene write <name> --from <file|->',
  '  character read <name> | character write <name> --from <file|->',
  '  animation read <name> | animation write <name> --from <file|-> | animation index',
  '  flowchart read | flowchart write --from <file|->',
  '  asset import <background|figure|bgm|vocal|video|tex> <source> [--name <destination>]',
  '  validate | preview [--port <number>] | build web --out <directory>',
  '  build desktop <Terre game name> | build android <Terre game name> [--server <Terre URL>]',
  '  terre list | terre describe <operationId> | terre call <operationId>',
  '    [--server <Terre URL>] [--params <JSON>] [--body <JSON>] [--upload <file> ...]',
  '  live list | live send <request> [--body <JSON>] | live wait <event>',
  '  scene search <literal> | scene replace <scene> --find <literal> --with <text> [--all]',
  '  scene undo <scene> --from <replacement receipt>',
  '  scene insert <scene> --from <JSON statements|-> [--line <insert before, 1-based>]',
  '  config read | config write --from <native config.txt|->',
  '  lsp diagnose <scene> | lsp complete <scene> --line <1-based> --column <1-based> [--server <Terre URL>]',
  '  template list | template read <path> | template write <path> --from <file|->',
  '  play run --from <JSON steps|-> [--url <URL> | --port <local port>]',
  '  editor run --from <JSON steps|-> [--url <editor URL> | --server <Terre URL>]',
  '    browser options: [--browser <channel>] [--profile <browser directory>] [--show]',
  '    live options: [--server <Terre URL>] [--launch <dedicated-preview-id>]',
].join('\n');

function readInput(file) {
  return file === '-' ? text(process.stdin) : fs.readFile(file, 'utf8');
}

async function main() {
  const { positionals: args, values: v } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string', default: '.' }, name: { type: 'string' },
      from: { type: 'string' }, out: { type: 'string' }, port: { type: 'string' },
      server: { type: 'string', default: 'http://localhost:3001' },
      params: { type: 'string' }, body: { type: 'string' }, upload: { type: 'string', multiple: true },
      launch: { type: 'string' },
      find: { type: 'string' }, with: { type: 'string' }, all: { type: 'boolean' },
      line: { type: 'string' }, column: { type: 'string' }, url: { type: 'string' },
      profile: { type: 'string' }, browser: { type: 'string' }, show: { type: 'boolean' },
      json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (v.help) return console.log(usage);
  const [group, action, name, source] = args;
  let result;
  if (group === 'scene' && action === 'search' && args.length === 3) {
    result = await require('./edit.cjs').search(v.project, name);
  } else if (group === 'scene' && action === 'replace' && args.length === 3) {
    result = await require('./edit.cjs').replace(v.project, name, v.find, v.with, v.all);
  } else if (group === 'scene' && action === 'undo' && args.length === 3 && v.from) {
    result = await require('./edit.cjs').undo(v.project, name, JSON.parse(await readInput(v.from)));
  } else if (group === 'scene' && action === 'insert' && args.length === 3 && v.from) {
    result = await require('./edit.cjs').insert(v.project, name, JSON.parse(await readInput(v.from)), v.line);
  } else if (group === 'config' && args.length === 2 && ['read', 'write'].includes(action)) {
    const { requireProject, storeFile } = require('./project.cjs');
    await requireProject(v.project);
    const file = 'game/config.txt';
    if (action === 'read') {
      result = await fs.readFile(path.join(v.project, file), 'utf8');
      if (!v.json) return process.stdout.write(result);
    } else {
      if (!v.from) throw new Error('Expected --from');
      const source = await readInput(v.from);
      result = await storeFile(v.project, file, temp => fs.writeFile(temp, source), true);
    }
  } else if (group === 'lsp' && ['complete', 'diagnose'].includes(action) && args.length === 3) {
    result = await require('./lsp.cjs').languageService(action, name, v);
  } else if (['play', 'editor'].includes(group) && action === 'run' && args.length === 2 && v.from) {
    result = await require('./browser.cjs').runBrowser(group, JSON.parse(await readInput(v.from)), v);
  } else if (group === 'template' && ['list', 'read', 'write'].includes(action) && args.length === (action === 'list' ? 2 : 3)) {
    if (action === 'write' && !v.from) throw new Error('Expected --from');
    result = await require('./template.cjs').template(v.project, action, name, action === 'write' ? await readInput(v.from) : undefined);
    if (action === 'read' && !v.json) return process.stdout.write(result);
  } else if (group === 'init' && args.length === 2) {
    result = await init(action, v.name ?? path.basename(path.resolve(action)));
  } else if (group === 'scene' && action === 'parse' && args.length === 3) {
    result = await parseScene(v.project, name);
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
  } else if (group === 'scene' && action === 'commands' && args.length === 2) {
    result = [...commandNames.values()];
  } else if (group === 'scene' && action === 'read' && args.length === 3) {
    result = await fs.readFile(path.join(v.project, sceneFile(name)), 'utf8');
    if (!v.json) return process.stdout.write(result);
  } else if (group === 'scene' && action === 'write' && args.length === 3 && v.from) {
    const script = await readInput(v.from);
    result = await writeScene(v.project, name, script);
  } else if (group === 'animation' && action === 'index' && args.length === 2) {
    result = await indexAnimations(v.project);
  } else if (['character', 'animation', 'flowchart'].includes(group) && args.length === (group === 'flowchart' ? 2 : 3)) {
    if (action === 'read') result = await readDocument(v.project, group, name);
    else if (action === 'write' && v.from) result = await writeDocument(v.project, group, name, await readInput(v.from));
    else throw new Error(usage);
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
  } else if (group === 'build' && ['desktop', 'android'].includes(action) && args.length === 3) {
    result = await buildPlatform(action, name, v.server);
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

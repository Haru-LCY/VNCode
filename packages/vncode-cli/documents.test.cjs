const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { promisify } = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const { readDocument, writeDocument } = require('./documents.cjs');
const { init } = require('./project.cjs');

test('native documents round trip and concurrent writes keep nested animations registered', async t => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'vncode-documents-'));
  t.after(() => fs.rm(project, { recursive: true, force: true }));
  await init(project, 'Documents');
  const cli = async (...args) => JSON.parse((await exec(process.execPath,
    [path.join(__dirname, 'cli.cjs'), ...args, '--project', project, '--json'])).stdout);
  const character = { version: 1, components: [{ name: 'body', src: 'body.webp' }], presets: { neutral: ['body'] }, custom: 'kept' };
  const input = path.join(project, 'input.json');
  await fs.writeFile(input, JSON.stringify(character));
  await cli('character', 'write', 'cast/lead', '--from', input);
  assert.deepEqual(await cli('character', 'read', 'cast/lead'), character);
  assert.deepEqual(await cli('flowchart', 'read'), { flowcharts: [] });
  const chart = { flowcharts: [{ id: 'main', nodes: [{ id: 'intro' }], edges: [] }] };
  await writeDocument(project, 'flowchart', undefined, JSON.stringify(chart));
  await assert.rejects(writeDocument(project, 'flowchart', undefined, '{"flowcharts":[null]}'));
  assert.deepEqual(await cli('flowchart', 'read'), chart);

  const legacy = [{ duration: 150, alpha: 1 }];
  await fs.writeFile(input, JSON.stringify(legacy));
  await Promise.all(['one', 'two', 'three'].map(name => cli('animation', 'write', 'chapter/' + name, '--from', input)));
  const index = JSON.parse(await fs.readFile(path.join(project, 'game/animation/animationTable.json')));
  assert.deepEqual(index.filter(name => name.startsWith('chapter/')), ['chapter/one', 'chapter/three', 'chapter/two']);
  assert.deepEqual(await cli('animation', 'read', 'chapter/one.json'), legacy);
  await assert.rejects(writeDocument(project, 'animation', 'animationTable', '{}'));
  await assert.rejects(writeDocument(project, 'character', '../escaped', JSON.stringify(character)));
  await assert.rejects(writeDocument(project, 'animation', 'chapter/one', '{"version":2}'));
  assert.deepEqual(await readDocument(project, 'animation', 'chapter/one'), legacy);
});

test('README includes every registered script, preview message and generated Terre operation', async () => {
  const readme = await fs.readFile(path.resolve(__dirname, '../../README.md'), 'utf8');
  const { commandNames } = require('./inspect.cjs');
  const protocol = require('@webgal/editor-preview-protocol');
  const api = await fs.readFile(path.resolve(__dirname, '../origine2/src/api/Api.ts'), 'utf8');
  const operations = [...api.matchAll(/@name (\w+Controller)([A-Z])(\w+)/g)]
    .map(([, controller, initial, rest]) => 'terre call ' + controller + '_' + initial.toLowerCase() + rest);
  assert.ok(operations.length > 0);
  for (const term of [...commandNames.values(), ...operations,
    ...protocol.PREVIEW_COMMAND_TYPES.map(name => 'live send ' + name),
    ...protocol.PREVIEW_QUERY_TYPES.map(name => 'live send ' + name),
    ...protocol.HOST_EVENT_TYPES.map(name => 'live wait ' + name)]) {
    assert.ok(readme.includes('\x60' + term + '\x60'), 'Missing README mapping: ' + term);
  }
});

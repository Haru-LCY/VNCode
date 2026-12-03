const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { init, writeScene } = require('./project.cjs');
const { parser, commandNames } = require('./inspect.cjs');
const { search, replace, undo, insert } = require('./edit.cjs');
const { writeDocument } = require('./documents.cjs');
const { validate } = require('./validate.cjs');
const { template } = require('./template.cjs');
const { build, startPreview } = require('./web.cjs');

async function workspace(t) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'vncode-author-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const game = path.join(temp, 'game');
  await init(game, 'Authoring');
  return { temp, game };
}

test('insert all WebGAL commands, search literals, undo only when the scene still matches', async t => {
  const { game } = await workspace(t);
  const raw = '\uFEFFsay:old.old;\r\nend;\n';
  const read = () => fs.readFile(path.join(game, 'game/scene/start.txt'), 'utf8');
  await writeScene(game, 'start', raw);
  assert.deepEqual((await search(game, 'old')).map(m => [m.line, m.column]), [[1, 6], [1, 10]]);
  await assert.rejects(replace(game, 'start', 'old', 'new'), /2 matches/);
  const edit = await replace(game, 'start', 'old', '$1', true);
  assert.ok((await read()).includes('$1.$1'));
  const statements = [...commandNames.values()].map(command => ({ command }));
  statements.push({ command: 'say', content: 'literal; here', args: { speaker: 'Alice', volume: 65, next: true } });
  const inserted = await insert(game, 'start', statements, 2);
  const body = await read();
  const parsed = parser.parse(body, 'start', '').sentenceList;
  assert.deepEqual(parsed.slice(1, 1 + commandNames.size).map(s => commandNames.get(s.command)), [...commandNames.values()]);
  const dialogue = parsed[1 + commandNames.size];
  assert.equal(dialogue.content, 'literal; here');
  assert.deepEqual(Object.fromEntries(dialogue.args.map(a => [a.key, a.value])), { speaker: 'Alice', volume: 65, next: true });
  await assert.rejects(undo(game, 'start', edit), /changed/);
  await assert.rejects(insert(game, 'start', [{ command: 'typo' }]), /Unknown/);
  await undo(game, 'start', inserted);
  await undo(game, 'start', edit);
  assert.equal(await read(), raw);
});

test('validate nested character, animation, template and condition diagnostics', async t => {
  const { game } = await workspace(t);
  const figure = { components: [{ name: 'face', src: 'face.webp' }], presets: { smile: ['absent'] } };
  await writeDocument(game, 'character', 'chapter/lead', JSON.stringify(figure));
  await writeDocument(game, 'animation', 'move', '{"version":1,"keyframes":[{"duration":-1}]}');
  await writeScene(game, 'start', 'character:chapter/lead.unknown;\ncharacter:chapter/lead -components=unknown;\nsetAnimation:absent;\nsay:OK -when=num>0;\nsay:no -when=num>;\n');
  const file = 'Stage/Choose/choose.scss';
  assert.ok((await template(game, 'list')).includes(file));
  await template(game, 'write', file, '.choice {');
  assert.equal(await template(game, 'read', file), '.choice {');
  await assert.rejects(template(game, 'write', '../escape.scss', ''));
  const { diagnostics } = await validate(game);
  assert.ok(diagnostics.some(d => d.message.includes('component image')));
  assert.ok(diagnostics.some(d => d.message.includes('in preset')));
  assert.ok(diagnostics.some(d => d.message.includes('duration/time')));
  assert.ok(diagnostics.some(d => d.type === 'stylesheet' && d.line === 1));
  assert.deepEqual(diagnostics.filter(d => d.file === 'game/scene/start.txt').map(d => [d.line, d.type]),
    [[1, 'character'], [2, 'character'], [3, 'setAnimation'], [5, 'condition']]);
});

test('conditional scene writes keep one winner when both start with the same source', async t => {
  const { game } = await workspace(t);
  await writeScene(game, 'start', 'draft;');
  const results = await Promise.allSettled(['one;', 'two;'].map(source => writeScene(game, 'start', source, 'draft;')));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /changed/);
});

test('custom engine preview and web export preserve engine files and refuse recursive output', async t => {
  const { temp, game } = await workspace(t);
  await fs.writeFile(path.join(game, 'index.html'), '<title>Custom</title>');
  await fs.writeFile(path.join(game, 'manifest.json'), '{"name":"Derived"}');
  await fs.writeFile(path.join(game, '.ignore'), 'private');
  await assert.rejects(build(game, path.join(game, 'dist')), /outside/);
  const { directory } = await build(game, path.join(temp, 'site'));
  assert.equal(await fs.readFile(path.join(directory, 'index.html'), 'utf8'), '<title>Custom</title>');
  await assert.rejects(fs.stat(path.join(directory, '.ignore')), { code: 'ENOENT' });
  const { server, url } = await startPreview(directory, 0);
  try {
    assert.equal(await (await fetch(url)).text(), '<title>Custom</title>');
    assert.deepEqual(await (await fetch(new URL('manifest.json', url))).json(), { name: 'Derived' });
  } finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }); }
});

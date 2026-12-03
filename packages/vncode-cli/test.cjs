const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');

const cli = path.join(__dirname, 'cli.cjs');
test('inspects native scripts in source order with one-based multiline spans', async t => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'vncode-'));
  t.after(() => fs.rm(project, { recursive: true, force: true }));
  const folder = path.join(project, 'game', 'scene', 'chapter');
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, 'start.txt'), [
    '; setup', 'changeBg:rain.webp;', 'changeFigure:hero.webp -left;',
    'Lin:Hello', '  |world;', 'changeFigure:none;', 'character:hero/smile;',
  ].join('\r\n'));
  const args = ['scene', 'inspect', 'chapter/start', '--project', project, '--json'];
  const run = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const { file, events } = JSON.parse(run.stdout);
  assert.equal(file, path.join('game', 'scene', 'chapter', 'start.txt'));
  assert.deepEqual(events.map(e => [e.line, e.endLine, e.kind]), [
    [2, 2, 'background'], [3, 3, 'figure'], [4, 5, 'dialogue'],
    [6, 6, 'figure'], [7, 7, 'figure'],
  ]);
  assert.equal(events[0].target, 'rain.webp');
  assert.equal(events[1].target, 'hero.webp');
  assert.equal(events[2].speaker, 'Lin');
  assert.equal(events[2].text, 'Hello|world');
  assert.equal(events[3].target, null);
  assert.equal(events[4].command, 'character');
});

test('invalid scene paths produce an error and leave JSON stdout empty', () => {
  for (const scene of ['../outside', 'missing']) {
    const result = spawnSync(process.execPath, [cli, 'scene', 'inspect', scene, '--json'], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /vncode:/);
  }
});

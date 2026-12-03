const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { init, importAsset, writeScene } = require('./project.cjs');
const { build } = require('./web.cjs');

test('native project creation, imports, branch diagnostics and standalone export', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'vncode-workflow-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const game = path.join(temp, 'game project');
  const validate = () => spawnSync(process.execPath, [path.join(__dirname, 'cli.cjs'), 'validate',
    '--json', '--project', game], { encoding: 'utf8' });
  await fs.mkdir(game);
  await init(game, 'Rain');
  await assert.rejects(init(game, 'Clobber'), /empty/);
  const image = path.join(game, 'game/background/bg.webp');
  await importAsset(game, 'background', image, 'night/rain.webp');
  await assert.rejects(importAsset(game, 'background', image, 'night/rain.webp'), { code: 'EEXIST' });
  await writeScene(game, 'start', 'changeBg:night/rain.webp;\nchoose:Stay:stay.txt|Leave:go;\n');
  let run = validate();
  assert.equal(run.status, 1);
  const issues = JSON.parse(run.stdout).diagnostics;
  assert.deepEqual(issues.map(d => [d.line, d.type, d.target]), [[2, 'scene', 'stay.txt'], [2, 'label', 'go']]);
  await writeScene(game, 'stay', 'Rain;\nend;');
  await writeScene(game, 'start', 'changeBg:night/rain.webp;\nchoose:Stay:stay.txt|Leave:go;\nlabel:go;\nend;');
  run = validate();
  assert.equal(run.status, 0, run.stdout);
  const bad = path.join(game, 'game/new/child');
  await assert.rejects(build(game, bad), /outside/);
  await assert.rejects(fs.stat(path.dirname(bad)), { code: 'ENOENT' });
  const { directory } = await build(game, path.join(temp, 'web'));
  assert.equal((await fs.stat(path.join(directory, 'index.html'))).isFile(), true);
  assert.equal(JSON.parse(await fs.readFile(path.join(directory, 'manifest.json'))).name, 'Rain');
  assert.equal(await fs.readFile(path.join(directory, 'game/scene/stay.txt'), 'utf8'), 'Rain;\nend;');
  await assert.rejects(build(game, directory), /empty/);
});

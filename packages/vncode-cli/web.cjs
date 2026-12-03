const fs = require('node:fs/promises');
const path = require('node:path');
const express = require('express');
const { base, stat, requireProject, publishDirectory } = require('./project.cjs');
const { parser } = require('./inspect.cjs');

const runtime = path.join(path.dirname(require.resolve('webgal-engine/package.json', {
  paths: [path.resolve(__dirname, '../terre2')],
})), 'dist');

async function hasCustomEngine(project) {
  await requireProject(project);
  return Boolean((await stat(path.join(project, 'index.html')))?.isFile());
}

async function manifest(project) {
  const config = parser.parseConfig(await fs.readFile(path.join(project, 'game/config.txt'), 'utf8'));
  const settings = new Map(config.map(item => [item.command, item.args.join('|')]));
  const data = JSON.parse(await fs.readFile(path.join(base, 'manifest.json'), 'utf8'));
  data.name = data.short_name = settings.get('Game_name') || data.name;
  data.description = settings.get('Description') || data.name;
  return data;
}

async function startPreview(project, port) {
  const custom = await hasCustomEngine(project);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port');
  const app = express();
  if (custom) app.use(express.static(project, { fallthrough: false }));
  app.get('/manifest.json', async (_req, res, next) => {
    try { res.json(await manifest(project)); } catch (err) { next(err); }
  });
  app.use('/game', express.static(path.join(project, 'game')));
  app.use('/lib', express.static(path.join(project, 'lib')));
  app.use('/icons', express.static(path.join(project, 'icons/web')), express.static(path.join(base, 'icons')));
  app.use(express.static(runtime));
  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => {
      resolve({ server, url: 'http://127.0.0.1:' + server.address().port + '/' });
    });
    server.once('error', reject);
  });
}

async function build(project, destination) {
  const custom = await hasCustomEngine(project);
  const target = path.resolve(destination);
  // Resolve through existing ancestors before creating a nested output directory.
  let ancestor = target;
  while (!(await stat(ancestor))) ancestor = path.dirname(ancestor);
  const realTarget = path.resolve(await fs.realpath(ancestor), path.relative(ancestor, target));
  for (const directory of custom ? ['.'] : ['game', 'icons', 'lib']) {
    const source = path.join(project, directory);
    if (!(await stat(source))) continue;
    const root = await fs.realpath(source);
    if (realTarget === root || realTarget.startsWith(root + path.sep)) throw new Error('Export outside ' + directory);
  }
  await publishDirectory(target, async stage => {
    if (custom) {
      // A derived engine can ship its own manifest, runtime bundles and supporting files.
      await fs.cp(project, stage, { recursive: true, dereference: true,
        filter: file => file === project || !path.basename(file).startsWith('.') });
      return;
    }
    await fs.cp(runtime, stage, { recursive: true });
    await fs.cp(path.join(base, 'icons'), path.join(stage, 'icons'), { recursive: true });
    for (const [src, dest] of [['game', 'game'], ['icons/web', 'icons'], ['lib', 'lib']]) {
      const source = path.join(project, src);
      if (await stat(source)) {
        await fs.cp(source, path.join(stage, dest), { recursive: true, dereference: true });
      }
    }
    await fs.writeFile(path.join(stage, 'manifest.json'), JSON.stringify(await manifest(project), null, 2));
  });
  return { directory: target, entry: path.join(target, 'index.html') };
}
async function preview(project, port) {
  const { url } = await startPreview(project, port);
  return { url };
}
module.exports = { preview, startPreview, build };

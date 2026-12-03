const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const templates = path.resolve(__dirname, '../terre2/assets/templates');
const base = path.join(templates, 'WebGAL_Template');
const categories = ['background', 'figure', 'bgm', 'vocal', 'video', 'tex'];

async function stat(file) {
  try { return await fs.lstat(file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

// A staged directory becomes visible only after all copies and writes succeed.
async function publishDirectory(destination, fill) {
  destination = path.resolve(destination);
  const existing = await stat(destination);
  if (existing && (!existing.isDirectory() || (await fs.readdir(destination)).length)) {
    throw new Error('Destination must be new or empty: ' + destination);
  }
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const stage = await fs.mkdtemp(path.join(path.dirname(destination), '.vncode-'));
  try {
    await fill(stage);
    await fs.rename(stage, destination);
  } finally { await fs.rm(stage, { recursive: true, force: true }); }
}

async function init(project, name) {
  if (!name.trim() || /[;\r\n]/.test(name)) throw new Error('Invalid game title');
  await publishDirectory(project, async stage => {
    const game = path.join(stage, 'game');
    await fs.cp(path.join(base, 'game'), game, { recursive: true, filter: source => source !== path.join(base, 'game/template') });
    await fs.cp(path.join(templates, 'WebGAL_Default_Template'), path.join(game, 'template'), { recursive: true });
    const config = path.join(game, 'config.txt');
    const defaults = await fs.readFile(config, 'utf8');
    await fs.writeFile(config, defaults.replace(/^Game_name:[^;]*;/m, () => 'Game_name:' + name + ';')
      .replace(/^Game_key:[^;]*;/m, 'Game_key:' + randomUUID() + ';'));
    await fs.writeFile(path.join(game, 'scene/start.txt'), 'Hello, WebGAL!;\nend;\n');
  });
  return { project: path.resolve(project), name };
}

function safeName(name) {
  if (!name || name.includes('\\') || path.isAbsolute(name) ||
      name.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Expected a relative project path: ' + name);
  }
  return name;
}

function sceneFile(name) {
  safeName(name);
  return path.join('game', 'scene', name.endsWith('.txt') ? name : name + '.txt');
}

async function requireProject(project) {
  if (!(await stat(path.join(project, 'game/config.txt')))?.isFile()) {
    throw new Error('Expected a WebGAL project containing game/config.txt: ' + project);
  }
}

async function storeFile(project, relative, fill, replace) {
  await requireProject(project);
  const root = await fs.realpath(project);
  let parent = root;
  for (const part of path.dirname(relative).split(path.sep)) {
    parent = path.join(parent, part);
    const entry = await stat(parent);
    if (entry && !entry.isDirectory()) throw new Error('Expected a project directory: ' + parent);
    await fs.mkdir(parent, { recursive: true });
  }
  const temp = path.join(parent, '.vncode-' + randomUUID());
  const destination = path.join(root, relative);
  try {
    await fill(temp);
    if (replace) await fs.rename(temp, destination);
    else await fs.link(temp, destination);
  } finally { await fs.rm(temp, { force: true }); }
  return { file: relative };
}

async function importAsset(project, category, source, name) {
  if (!categories.includes(category)) throw new Error('Asset categories: ' + categories.join(', '));
  const dest = path.join('game', category, safeName(name || path.basename(source)));
  return storeFile(project, dest, file => fs.copyFile(source, file), false);
}

async function writeScene(project, scene, source, expected) {
  const file = sceneFile(scene);
  const root = await fs.realpath(project);
  const release = await require('proper-lockfile').lock(root, {
    lockfilePath: path.join(root, '.vncode-scene-write.lock'),
    retries: { retries: 20, minTimeout: 10, maxTimeout: 100, randomize: true },
  });
  try {
    if (expected !== undefined && expected !== await fs.readFile(path.join(root, file), 'utf8')) {
      throw new Error('Scene has changed since this edit');
    }
    return await storeFile(root, file, temp => fs.writeFile(temp, source), true);
  } finally { await release(); }
}

async function listScenes(project) {
  const result = [];
  async function visit(prefix) {
    const entries = await fs.readdir(path.join(project, 'game/scene', prefix), { withFileTypes: true });
    for (const entry of entries) {
      const name = path.join(prefix, entry.name);
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile() && name.endsWith('.txt')) result.push(name);
    }
  }
  await visit('');
  return result.sort();
}

module.exports = { base, stat, init, safeName, sceneFile, listScenes, importAsset, writeScene, storeFile, requireProject, publishDirectory };

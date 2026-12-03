const fs = require('node:fs/promises');
const path = require('node:path');
const { safeName, storeFile, requireProject } = require('./project.cjs');

function documentFile(kind, name) {
  if (kind === 'flowchart') return 'game/flowchart.json';
  safeName(name);
  if (kind === 'character') return path.join('game/figure', name, 'figure.json');
  if (name.split('/').some(part => part.startsWith('.'))) throw new Error('Animation names must be visible to Terre');
  const filename = name.endsWith('.json') ? name : name + '.json';
  if (path.basename(filename).toLowerCase() === 'animationtable.json') throw new Error('Use animation index to rebuild the animation table');
  return path.join('game/animation', filename);
}

async function readDocument(project, kind, name) {
  await requireProject(project);
  try {
    const source = await fs.readFile(path.join(project, documentFile(kind, name)), 'utf8');
    // Terre opens empty legacy files as new editor documents.
    if (!source.trim() && kind === 'character') return { version: 1, canvas: { width: 2560, height: 1440 }, components: [], presets: {} };
    if (!source.trim() && kind === 'animation') return { version: 2, keyframes: [] };
    return JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch (error) {
    if (kind === 'flowchart' && error.code === 'ENOENT') return { flowcharts: [] };
    throw error;
  }
}

async function animationNames(root, prefix = '') {
  const names = [];
  for (const entry of await fs.readdir(path.join(root, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const name = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) names.push(...await animationNames(root, name));
    else if (entry.isFile() && /\.json$/i.test(name) && entry.name.toLowerCase() !== 'animationtable.json') {
      names.push(name.slice(0, -5));
    }
  }
  return names.sort((left, right) => left.localeCompare(right));
}

async function indexAnimations(project) {
  await requireProject(project);
  const root = path.join(project, 'game/animation');
  const file = 'game/animation/animationTable.json';
  // A second writer can publish an animation during a scan. Reconcile before returning.
  let names;
  do {
    names = await animationNames(root);
    await storeFile(project, file, tmp => fs.writeFile(tmp, JSON.stringify(names, null, 2) + '\n'), true);
  } while (JSON.stringify(names) !== JSON.stringify(await animationNames(root)));
  return { file, count: names.length };
}

function assertDocument(kind, value) {
  if (kind === 'character') {
    if (value && [undefined, 1].includes(value.version) && Array.isArray(value.components)) return;
    throw new Error('Expected a WebGAL character document with a components array');
  }
  if (kind === 'animation') {
    if (Array.isArray(value) || (value && [undefined, 1, 2].includes(value.version) && Array.isArray(value.keyframes))) return;
    throw new Error('Expected a v1 animation array or a v1/v2 keyframes document');
  }
  if (!Array.isArray(value?.flowcharts) || value.flowcharts.some(chart =>
    !Array.isArray(chart?.nodes) || !Array.isArray(chart.edges))) {
    throw new Error('Expected a flowcharts array with nodes and edges for each chart');
  }
}

async function writeDocument(project, kind, name, source) {
  const file = documentFile(kind, name);
  const value = JSON.parse(source.replace(/^\uFEFF/, ''));
  assertDocument(kind, value);
  const result = await storeFile(project, file, tmp => fs.writeFile(tmp, JSON.stringify(value, null, 2) + '\n'), true);
  if (kind === 'animation') await indexAnimations(project);
  return result;
}

module.exports = { readDocument, writeDocument, indexAnimations };

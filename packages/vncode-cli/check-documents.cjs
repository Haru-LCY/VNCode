const fs = require('node:fs/promises');
const path = require('node:path');
const { safeName } = require('./project.cjs');

async function documentChecks(project, diagnostics) {
  const characters = new Map();
  const animations = new Set();
  const issue = (file, message) => diagnostics.push({ file, line: null, type: 'document', message });
  async function load(file, emptyDocument) {
    try {
      const source = (await fs.readFile(path.join(project, file), 'utf8')).replace(/^\uFEFF/, '');
      return !source.trim() && emptyDocument ? emptyDocument : JSON.parse(source);
    } catch (error) {
      issue(file, error.message);
    }
  }
  const readDir = async dir => {
    try { return await fs.readdir(path.join(project, dir), { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  };
  async function visitFigures(dir) {
    for (const entry of await readDir(dir)) {
      const file = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) await visitFigures(file);
      else if (entry.name === 'figure.json') {
        const doc = await load(file, { components: [] });
        if (!Array.isArray(doc?.components)) { issue(file, 'Expected components array'); continue; }
        const layers = new Set();
        for (const layer of doc.components) {
          if (!layer?.name || layers.has(layer.name)) issue(file, 'Empty or duplicate component name: ' + layer?.name);
          layers.add(layer?.name);
          try {
            const src = decodeURIComponent(layer.src.trim().split(/[?#]/, 1)[0]);
            const normalized = path.posix.normalize(src);
            if (src.split('/').includes('..') || /^\w+:/.test(src) || !/\.(png|webp|jpe?g|avif|bmp|svg)$/i.test(src)) throw new Error();
            const info = await fs.stat(path.join(project, dir, safeName(normalized)));
            if (!info.isFile()) throw new Error();
          } catch { issue(file, 'Invalid or missing component image: ' + layer?.src); }
        }
        const presets = doc.presets ?? {};
        for (const [preset, list] of Object.entries(presets)) {
          if (!Array.isArray(list) || !list.length || list.some(name => !layers.has(name))) issue(file, 'Invalid component list in preset: ' + preset);
        }
        characters.set(path.posix.relative('game/figure', dir), { layers, presets });
      }
    }
  }
  await visitFigures('game/figure');
  async function visitStyles(dir) {
    for (const entry of await readDir(dir)) {
      const file = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) await visitStyles(file);
      else if (entry.isFile() && /\.(scss|css)$/i.test(entry.name)) {
        const source = await fs.readFile(path.join(project, file), 'utf8');
        try { require('postcss-scss').parse(source, { from: file }); }
        catch (error) { diagnostics.push({ file, line: error.line, column: error.column, type: 'stylesheet', message: error.reason || error.message }); }
      } else if (file === 'game/template/template.json') await load(file);
    }
  }
  await visitStyles('game/template');
  if ((await readDir('game/animation')).some(entry => entry.name === 'animationTable.json')) {
    const table = 'game/animation/animationTable.json';
    const names = await load(table);
    if (!Array.isArray(names)) issue(table, 'Expected animation name array');
    else for (const name of names) {
      try { safeName(name); } catch { issue(table, 'Invalid animation name: ' + name); continue; }
      animations.add(name);
      const file = 'game/animation/' + name + '.json';
      const doc = await load(file, { version: 2, keyframes: [] });
      if (!doc) continue;
      const legacy = Array.isArray(doc);
      const frames = legacy ? doc : doc.keyframes;
      if (!Array.isArray(frames)) { issue(file, 'Expected animation frames'); continue; }
      for (const [i, frame] of frames.entries()) {
        const time = frame?.[legacy || doc.version === 1 ? 'duration' : 'time'];
        if (!frame || Array.isArray(frame) || typeof frame !== 'object' || (time !== undefined && (!Number.isFinite(time) || time < 0))) {
          issue(file, 'Invalid frame or duration/time at frame ' + (i + 1));
        }
      }
    }
  }
  return { characters, animations };
}

function characterIssue(sentence, characters) {
  if (!sentence.content || sentence.args.some(a => a.key === 'clear' && a.value === true)) return;
  const target = sentence.content.replaceAll('\\', '/');
  const dot = target.lastIndexOf('.');
  const hasPreset = dot > target.lastIndexOf('/');
  const name = hasPreset ? target.slice(0, dot) : target;
  const doc = characters.get(name);
  if (!doc) return 'Missing character: ' + name;
  const selected = sentence.args.find(a => a.key === 'components')?.value;
  if ((typeof selected === 'string' || typeof selected === 'number') && String(selected).trim()) {
    const missing = String(selected).split(',').map(s => s.trim()).filter(s => s && !doc.layers.has(s));
    if (missing.length) return 'Missing character component: ' + missing.join(', ');
  } else if (hasPreset && target.slice(dot + 1) && !Object.hasOwn(doc.presets, target.slice(dot + 1))) return 'Missing character preset: ' + target;
}
module.exports = { documentChecks, characterIssue };

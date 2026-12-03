const fs = require('node:fs/promises');
const path = require('node:path');
const { parser, commandNames } = require('./inspect.cjs');
const { requireProject, safeName, listScenes, sceneFile } = require('./project.cjs');
const { documentChecks, characterIssue } = require('./check-documents.cjs');
const { compile } = require('angular-expressions');

// WebGAL's parser fileType enum, in its published numeric order.
const assetTypes = ['background', 'bgm', 'figure', 'scene', 'tex', 'vocal', 'video'];

async function validate(project) {
  await requireProject(project);
  const scenes = await listScenes(project);
  const diagnostics = [];
  const skipped = [];
  const { characters, animations } = await documentChecks(project, diagnostics);
  async function check(file, line, type, target) {
    if (/^(https?:\/\/|data:)/i.test(target) || /[{}]/.test(target)) {
      skipped.push({ file, line, type, target });
      return;
    }
    let exists = false;
    if (target) {
      try {
        const info = await fs.stat(path.join(project, 'game', type, safeName(target)));
        exists = info.isFile();
      } catch (error) {
        if (error.code && !['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
      }
    }
    if (!exists) diagnostics.push({ file, line, type, target, message: 'Missing ' + type + ': ' + target });
  }
  await check('game/config.txt', null, 'scene', 'start.txt');
  const config = await fs.readFile(path.join(project, 'game/config.txt'), 'utf8');
  for (const [index, text] of config.split(/\r?\n/).entries()) {
    const item = parser.parseConfig(text)[0];
    const category = { Title_img: 'background', Title_bgm: 'bgm' }[item?.command];
    if (category && item.args[0]) await check('game/config.txt', index + 1, category, item.args[0]);
  }
  for (const scene of scenes) {
    const file = sceneFile(scene);
    const source = await fs.readFile(path.join(project, file), 'utf8');
    const { sentenceList } = parser.parse(source.replace(/^\uFEFF/, ''), scene, file);
    const labels = new Set(sentenceList.filter(s => commandNames.get(s.command) === 'label').map(s => s.content));
    for (const s of sentenceList) {
      const command = commandNames.get(s.command);
      const line = s.startLine + 1;
      const condition = s.args.find(arg => arg.key === 'when')?.value;
      if (typeof condition === 'string') {
        if (/[{}]/.test(condition)) skipped.push({ file, line, type: 'condition', target: condition });
        else {
          try { compile(condition, { csp: true, cache: Object.create(null) }); }
          catch { diagnostics.push({ file, line, type: 'condition', target: condition, message: 'Invalid -when expression' }); }
        }
      }
      if (command === 'character' || command === 'setAnimation') {
        if (/[{}]/.test(s.content) || s.args.some(arg => arg.key === 'components' && /[{}]/.test(arg.value))) {
          skipped.push({ file, line, type: command, target: s.content });
        } else {
          const msg = command === 'character' ? characterIssue(s, characters) :
            (!animations.has(s.content) && 'Animation not in project index: ' + s.content);
          if (msg) diagnostics.push({ file, line, type: command, target: s.content, message: msg });
        }
      }
      for (const asset of s.sentenceAssets) await check(file, line, assetTypes[asset.type], asset.name);
      const extra = { playEffect: 'vocal', unlockBgm: 'bgm', unlockCg: 'background',
        callScene: 'scene', changeScene: 'scene' }[command];
      if (extra && s.content) await check(file, line, extra, s.content);
      let jumps = [];
      if (command === 'choose' || command === 'chooseLabel') {
        jumps = s.content.split(/(?<!\\)\|/).map(option => option.split(/(?<!\\):/)[1]?.trim() || '');
      } else if (command === 'jumpLabel') jumps = [s.content];
      for (const target of jumps) {
        if (/[{}]/.test(target)) skipped.push({ file, line, type: 'jump', target });
        else if (command === 'choose' && /(?<!\\)\./.test(target)) await check(file, line, 'scene', target);
        else if (!labels.has(target)) diagnostics.push({ file, line, type: 'label', target, message: 'Missing label: ' + target });
      }
    }
  }
  return { ok: diagnostics.length === 0, scenes: scenes.length, diagnostics, skipped };
}
module.exports = { validate };

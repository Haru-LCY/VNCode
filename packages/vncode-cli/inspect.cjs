const fs = require('node:fs/promises');
const path = require('node:path');
const { default: SceneParser, SCRIPT_CONFIG, ADD_NEXT_ARG_LIST } = require('webgal-parser/build/cjs/index.cjs');

const parser = new SceneParser(undefined, name => name, ADD_NEXT_ARG_LIST, SCRIPT_CONFIG);
const commandNames = new Map(SCRIPT_CONFIG.map(({ scriptType, scriptString }) => [scriptType, scriptString]));
const figureCommands = new Set(['changeFigure', 'changeFigureDiff', 'character']);

async function inspectScene(project, scene) {
  if (!scene || path.isAbsolute(scene) || scene.split(/[\\/]/).some(part => !part || part === '..' || part === '.')) {
    throw new Error('Expected a scene name relative to game/scene.');
  }
  const sceneName = scene.endsWith('.txt') ? scene : scene + '.txt';
  const file = path.join('game', 'scene', sceneName);
  const source = await fs.readFile(path.resolve(project, file), 'utf8');
  const parsed = parser.parse(source.replace(/^\uFEFF/, ''), sceneName, file);
  const events = [];
  for (const sentence of parsed.sentenceList) {
    if (sentence.isLineBreakHolder) continue;
    const command = commandNames.get(sentence.command);
    const location = { line: sentence.startLine + 1, endLine: sentence.endLine + 1 };
    if (command === 'say') {
      const speaker = sentence.args.find(arg => arg.key === 'speaker')?.value ?? null;
      events.push({ ...location, kind: 'dialogue', speaker, text: sentence.content });
    } else if (command === 'changeBg' || figureCommands.has(command)) {
      const kind = command === 'changeBg' ? 'background' : 'figure';
      events.push({ ...location, kind, command, target: sentence.content || null, args: sentence.args });
    }
  }
  return { file, events };
}

module.exports = { inspectScene };

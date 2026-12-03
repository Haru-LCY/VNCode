const fs = require('node:fs/promises');
const path = require('node:path');
const { default: SceneParser, SCRIPT_CONFIG, ADD_NEXT_ARG_LIST } = require('webgal-parser/build/cjs/index.cjs');

const { sceneFile } = require('./project.cjs');
const parser = new SceneParser(() => {}, name => name, ADD_NEXT_ARG_LIST, SCRIPT_CONFIG);
const commandNames = new Map(SCRIPT_CONFIG.map(({ scriptType, scriptString }) => [scriptType, scriptString]));
const figureCommands = new Set(['changeFigure', 'changeFigureDiff', 'character']);

async function parseScene(project, scene) {
  const file = sceneFile(scene);
  const source = await fs.readFile(path.resolve(project, file), 'utf8');
  const { sentenceList } = parser.parse(source.replace(/^\uFEFF/, ''), scene, file);
  return { file, sentences: sentenceList.filter(s => !s.isLineBreakHolder).map(s => ({
    line: s.startLine + 1, endLine: s.endLine + 1, command: commandNames.get(s.command) ?? s.commandRaw,
    content: s.content, args: s.args, comment: s.inlineComment,
  })) };
}

async function inspectScene(project, scene) {
  const { file, sentences } = await parseScene(project, scene);
  const events = [];
  for (const sentence of sentences) {
    const { command, line, endLine } = sentence;
    const location = { line, endLine };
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

module.exports = { inspectScene, parseScene, parser, commandNames };

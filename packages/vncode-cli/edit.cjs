const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { sceneFile, listScenes, writeScene } = require('./project.cjs');
const { parser, commandNames } = require('./inspect.cjs');

function digest(text) {
  return createHash('sha256').update(text).digest('hex');
}

async function search(project, needle) {
  if (!needle || /[\r\n]/.test(needle)) throw new Error('Expected one nonempty line of literal search text');
  const matches = [];
  for (const name of await listScenes(project)) {
    const file = sceneFile(name);
    const source = await fs.readFile(path.join(project, file), 'utf8');
    source.split(/\r\n|\r|\n/).forEach((line, index) => {
      let column = line.indexOf(needle);
      while (column !== -1) {
        matches.push({ file, line: index + 1, column: column + 1, text: line });
        column = line.indexOf(needle, column + needle.length);
      }
    });
  }
  return matches;
}

async function replace(project, scene, find, replacement, all) {
  if (!find || replacement === undefined) throw new Error('Expected --find <text> and --with <replacement>');
  const file = sceneFile(scene);
  const before = await fs.readFile(path.join(project, file), 'utf8');
  const parts = before.split(find);
  const count = parts.length - 1;
  if (!count || (count > 1 && !all)) throw new Error('Found ' + count + ' matches; specify unique text or use --all for multiple matches');
  const after = parts.join(replacement);
  await writeScene(project, scene, after, before);
  return { file, count, before, afterSha256: digest(after) };
}

async function undo(project, scene, receipt) {
  const file = sceneFile(scene);
  if (receipt?.file !== file || typeof receipt.before !== 'string') throw new Error('Invalid receipt for ' + file);
  const current = await fs.readFile(path.join(project, file), 'utf8');
  if (digest(current) !== receipt.afterSha256) {
    throw new Error('Scene has changed since this edit');
  }
  return writeScene(project, scene, receipt.before, current);
}

function scriptToken(value) {
  const raw = String(value);
  if (/[\r\n]| -|\\$/.test(raw)) throw new Error('This value requires native syntax; use scene write');
  return raw.replaceAll(';', '\\;');
}

function formatStatement(statement) {
  const { command, content = '', args = {} } = statement || {};
  if (![...commandNames.values()].includes(command)) throw new Error('Unknown WebGAL command: ' + command);
  if (typeof content !== 'string' || !args || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('Expected string content and an args object');
  }
  const tokens = [command + ':' + scriptToken(content)];
  for (const [key, value] of Object.entries(args)) {
    if (!/^[\w.-]+$/.test(key) || !['string', 'number', 'boolean'].includes(typeof value)) throw new Error('Invalid argument: ' + key);
    tokens.push('-' + key + (value === true ? '' : '=' + scriptToken(value)));
  }
  return tokens.join(' ') + ';';
}

async function insert(project, scene, statements, line) {
  if (!Array.isArray(statements) || !statements.length) throw new Error('Expected a nonempty JSON array of statements');
  const file = sceneFile(scene);
  const before = await fs.readFile(path.join(project, file), 'utf8');
  const bom = before.startsWith('\uFEFF') ? '\uFEFF' : '';
  const body = before.slice(bom.length);
  const eol = body.match(/\r\n|\r|\n/)?.[0] ?? '\n';
  const starts = [0];
  for (const end of body.matchAll(/\r\n|\r|\n/g)) starts.push(end.index + end[0].length);
  if (starts.at(-1) !== body.length) starts.push(body.length);
  const at = line === undefined ? starts.length - 1 : Number(line) - 1;
  if (!Number.isInteger(at) || at < 0 || at >= starts.length) throw new Error('Insert line outside scene');
  const parsed = parser.parse(body, scene, file).sentenceList;
  if (parsed.some(s => s.startLine < at && at <= s.endLine)) throw new Error('Insert would split a multiline statement');
  const entries = statements.map(formatStatement);
  // Keep all original bytes, including a BOM and mixed line endings, outside the insertion.
  const split = starts[at];
  const head = body.slice(0, split);
  const prefix = head && !/[\r\n]$/.test(head) ? eol : '';
  const after = bom + head + prefix + entries.join(eol) + eol + body.slice(split);
  await writeScene(project, scene, after, before);
  return { file, count: entries.length, before, afterSha256: digest(after) };
}

module.exports = { search, replace, undo, insert };

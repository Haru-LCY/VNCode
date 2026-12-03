const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const WebSocket = require('ws');
const { sceneFile } = require('./project.cjs');

async function languageService(action, scene, options) {
  const project = path.resolve(options.project);
  const filename = path.join(project, sceneFile(scene));
  const text = await fs.readFile(filename, 'utf8');
  const uri = pathToFileURL(filename).href;
  const lines = text.split(/\r\n|\r|\n/);
  const line = Number(options.line ?? 1) - 1;
  const character = Number(options.column ?? 1) - 1;
  if (action === 'complete' && (!Number.isInteger(line) || !Number.isInteger(character) ||
      line < 0 || line >= lines.length || character < 0 || character > lines[line].length)) {
    throw new Error('Position is outside the scene (line and column start at 1)');
  }
  const url = new URL('/api/lsp2', options.server);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    let finished = false;
    let completionRequested = false;
    const send = message => socket.send(JSON.stringify({ jsonrpc: '2.0', ...message }));
    function finish(error, result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) reject(error); else resolve(result);
      socket.close();
    }
    const timer = setTimeout(() => finish(new Error('Terre language service timed out')), 10000);
    socket.on('error', error => finish(error));
    socket.once('close', () => { if (!finished) finish(new Error('Terre closed the LSP connection')); });
    socket.once('open', () => send({ id: 1, method: 'initialize', params: { processId: null, rootUri: null, capabilities: {} } }));
    socket.on('message', buffer => {
      if (finished) return;
      let msg;
      try { msg = JSON.parse(buffer); } catch (err) { return finish(err); }
      if (msg.method && msg.id !== undefined) return send({ id: msg.id, result: null });
      if (msg.error) return finish(new Error(msg.error.message));
      if (msg.id === 1) {
        send({ method: 'initialized', params: {} });
        send({ id: 2, method: 'textDocument/setBasePath', params: { basePath: 'games/' + path.basename(project) + '/game/' } });
      } else if (msg.id === 2) {
        send({ method: 'textDocument/didOpen', params: { textDocument: { uri, version: 1, languageId: 'webgal', text } } });
      } else if (msg.method === 'textDocument/publishDiagnostics' && msg.params.uri === uri) {
        if (action === 'diagnose') return finish(null, msg.params);
        if (completionRequested) return;
        completionRequested = true;
        send({ id: 3, method: 'textDocument/completion', params: { textDocument: { uri }, position: { line, character } } });
      } else if (msg.id === 3) finish(null, msg.result);
    });
  });
}
module.exports = { languageService };

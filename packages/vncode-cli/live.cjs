const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const protocol = require('@webgal/editor-preview-protocol');

function live(action, type, options) {
  const { PREVIEW_COMMAND_TYPES: commands, PREVIEW_QUERY_TYPES: queries, HOST_EVENT_TYPES: events } = protocol;
  if (action === 'list') return { commands, queries, events };
  const valid = action === 'wait' ? events : [...commands, ...queries];
  if (!valid.includes(type)) throw new Error('Unknown preview message: ' + type);
  const url = new URL('/api/webgalsync', options.server);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const id = randomUUID();
  const envelope = protocol.createRequestEnvelope(type, id, JSON.parse(options.body || '{}'));
  if (options.launch) envelope.embeddedLaunchId = options.launch;
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, protocol.EDITOR_PREVIEW_PROTOCOL_V1_SUBPROTOCOL);
    const timer = setTimeout(() => { reject(new Error('Timed out waiting for ' + type)); socket.terminate(); }, 10000);
    socket.once('open', () => { if (action === 'send') socket.send(JSON.stringify(envelope)); });
    socket.on('message', data => {
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      if (msg.type !== type) return;
      if (action === 'wait') {
        if (msg.kind !== 'event' || (options.launch && msg.embeddedLaunchId !== options.launch)) return;
      } else if (msg.requestId !== id || !['response', 'error'].includes(msg.kind)) return;
      if (msg.kind === 'error') reject(new Error(msg.error.message || msg.error.code));
      else resolve(msg);
      socket.close();
    });
    socket.once('error', reject);
    socket.once('close', () => {
      clearTimeout(timer);
      reject(new Error('Terre closed the preview connection'));
    });
  });
}
module.exports = { live };

const fs = require('node:fs/promises');
const path = require('node:path');

async function request(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  if (!response.ok) throw new Error('Terre HTTP ' + response.status + ': ' + text);
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

async function terre(action, id, options) {
  const origin = new URL(options.server).origin;
  const spec = await request(origin + '/api-json');
  const operations = [];
  for (const [route, methods] of Object.entries(spec.paths)) {
    for (const [method, info] of Object.entries(methods)) {
      if (info.operationId) operations.push({ id: info.operationId, method, route, info });
    }
  }
  if (action === 'list') return operations.map(({ id, method, route }) => ({ id, method, route }));
  const op = operations.find(item => item.id === id);
  if (!op) throw new Error('Unknown Terre operation: ' + id);
  if (action === 'describe') {
    const schema = op.info.requestBody?.content?.['application/json']?.schema;
    return { ...op, body: schema?.$ref ? spec.components.schemas[schema.$ref.split('/').pop()] : schema };
  }
  const params = JSON.parse(options.params || '{}');
  const route = op.route.replace(/\{([^}]+)\}/g, (_, key) => {
    if (!(key in params)) throw new Error('Missing route parameter ' + key);
    return encodeURIComponent(params[key]);
  });
  const url = new URL(route, origin);
  for (const param of op.info.parameters || []) {
    if (param.in === 'query' && param.name in params) url.searchParams.set(param.name, params[param.name]);
  }
  const body = options.body === undefined ? undefined : JSON.parse(options.body);
  const init = { method: op.method.toUpperCase() };
  if (options.upload?.length) {
    const form = new FormData();
    const field = op.id === 'ManageTemplateController_importTemplate' ? 'file' : 'files';
    if (field === 'file' && options.upload.length !== 1) throw new Error('Expected one template ZIP');
    for (const [key, value] of Object.entries(body || {})) form.append(key, String(value));
    for (const file of options.upload) form.append(field, new Blob([await fs.readFile(file)]), path.basename(file));
    init.body = form;
  } else if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  return request(url, init);
}
async function buildPlatform(platform, gameName, server) {
  const call = (id, params = {}) => terre('call', id, { server, params: JSON.stringify(params) });
  const games = await call('ManageGameController_getGameList');
  if (!games.some(game => game.dir === gameName)) throw new Error('Unknown Terre game directory: ' + gameName);
  const operation = 'ManageGameController_ejectGameAs' + (platform === 'android' ? 'Android' : 'Exe');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(server).hostname);
  if (!local) {
    await call(operation, { gameName });
    return { operation, gameName, status: 'requested' };
  }
  const { activeUserDataRoot } = await call('UserDataController_getStatus');
  const root = path.join(activeUserDataRoot, 'Exported_Games', gameName);
  let entry = 'android/app/src/main/assets/webgal/game/config.txt';
  if (platform === 'desktop') {
    const { platform: os } = await call('AppController_getOsInfo');
    entry = { darwin: 'WebGAL.app/Contents/Resources/app.asar', win32: 'electron-windows/resources/app.asar',
      linux: 'electron-linux/resources/app.asar' }[os];
    if (!entry) throw new Error('Unsupported Terre desktop platform: ' + os);
  }
  const file = path.join(root, entry);
  const { stat } = require('./project.cjs');
  const previous = await stat(file);
  await call(operation, { gameName });
  const output = await stat(file);
  if (!output?.isFile() || !output.size || (previous && previous.ino === output.ino && previous.ctimeMs === output.ctimeMs)) {
    throw new Error('Terre did not produce a fresh export at ' + file + '. Check the platform template and Terre log.');
  }
  return { operation, gameName, directory: path.join(root, entry.split('/')[0]), checked: file };
}
module.exports = { terre, buildPlatform };

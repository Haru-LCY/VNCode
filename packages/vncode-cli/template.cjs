const fs = require('node:fs/promises');
const path = require('node:path');
const { requireProject, safeName, storeFile } = require('./project.cjs');

async function template(project, action, name, source) {
  await requireProject(project);
  const base = 'game/template';
  if (action === 'list') {
    const files = [];
    async function visit(prefix) {
      for (const entry of await fs.readdir(path.join(project, base, prefix), { withFileTypes: true })) {
        const relative = path.join(prefix, entry.name);
        if (entry.isDirectory()) await visit(relative);
        else if (entry.isFile()) files.push(relative);
      }
    }
    await visit('');
    return files.sort();
  }
  const file = path.join(base, safeName(name));
  if (!/\.(scss|css|json)$/i.test(file)) throw new Error('Expected a template stylesheet or JSON document');
  if (action === 'read') return fs.readFile(path.join(project, file), 'utf8');
  if (/\.json$/i.test(file)) JSON.parse(source);
  return storeFile(project, file, temp => fs.writeFile(temp, source), true);
}
module.exports = { template };

const { chromium } = require('playwright-core');
const { startPreview } = require('./web.cjs');

async function runBrowser(target, steps, options) {
  if (!Array.isArray(steps) || steps.length === 0) throw new Error('Expected a nonempty JSON array of steps');
  const preview = target === 'play' && !options.url ? await startPreview(options.project, Number(options.port || 0)) : null;
  let context;
  const results = [];
  try {
    context = await chromium.launchPersistentContext(options.profile || '', {
      channel: options.browser || 'chrome', headless: !options.show, locale: 'zh-CN',
    });
    const page = context.pages()[0] || await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(options.url || preview?.url || options.server);
    for (const [index, step] of steps.entries()) {
      try {
        const value = await execute(page, step, target);
        results.push({ step: index + 1, action: step.action, value });
      } catch (error) {
        throw new Error('Step ' + (index + 1) + ' (' + step?.action + '): ' + error.message);
      }
    }
    return results;
  } finally {
    try { await context?.close(); }
    finally { preview?.server.close(); }
  }
}

async function execute(page, step, target) {
  const view = step.frame ? page.frameLocator(step.frame) : page;
  const button = text => view.getByText(text, { exact: true }).filter({ visible: true }).first();
  const element = () => step.selector ? view.locator(step.selector).first() : button(step.text);
  switch (step.action) {
    case 'start': {
      await button('PRESS THE SCREEN TO START').click();
      const language = button(step.language || '简体中文');
      const start = button(step.text || '开始游戏');
      // The language picker appears only on a new profile without a configured locale.
      await language.or(start).first().waitFor();
      if (await language.isVisible()) await language.click();
      await start.click();
      break;
    }
    case 'next':
      await view.locator('#FullScreenClick').dispatchEvent('click');
      break;
    case 'choose': {
      const choice = view.locator('#chooseContainer').getByText(step.text, { exact: true });
      const limit = step.advance ?? 0;
      if (!Number.isInteger(limit) || limit < 0 || limit > 100) throw new Error('Expected advance between 0 and 100');
      for (let n = 0; n < limit && !await choice.isVisible(); n++) {
        if (await view.locator('#chooseContainer').innerText()) break;
        await view.locator('#FullScreenClick').dispatchEvent('click');
        await choice.waitFor({ timeout: 300 }).catch(() => {});
      }
      await choice.click();
      break;
    }
    case 'click': await element().click(); break;
    case 'press': await element().press(step.key); break;
    case 'fill': await element().fill(step.value); break;
    case 'hover': await element().hover(); break;
    case 'select': await element().selectOption(step.value); break;
    case 'drag': await element().dragTo(view.locator(step.to)); break;
    case 'reload': await page.reload(); break;
    case 'snapshot': return view.locator(step.selector || 'body').ariaSnapshot();
    case 'upload': await element().setInputFiles(step.files); break;
    case 'download': {
      if (!step.path) throw new Error('Expected download path');
      const pending = page.waitForEvent('download', { timeout: 10000 });
      const [download] = await Promise.all([pending, element().click()]);
      await download.saveAs(step.path);
      return step.path;
    }
    case 'expect': await element().waitFor({ state: 'visible' }); break;
    case 'text': return element().innerText();
    case 'dialogue': {
      if (!step.text) throw new Error('Expected nonempty dialogue');
      const limit = step.advance ?? 0;
      if (!Number.isInteger(limit) || limit < 0 || limit > 100) throw new Error('Invalid advance limit');
      const current = await view.locator('body').elementHandle();
      const frame = await current.ownerFrame();
      const matches = expected => {
        const words = [...document.querySelectorAll('.Textelement_start, [class*="TextBox_textElement_start"], [class*="TextBox_textElement_Settled"]')];
        const visible = words.filter(el => el.getClientRects().length);
        const text = visible.map(el => el.firstElementChild?.firstChild?.textContent ?? el.textContent ?? '').join('');
        return text.includes(expected);
      };
      for (let n = 0; n < limit; n++) {
        if (await frame.waitForFunction(matches, step.text, { timeout: 500 }).then(() => true, () => false)) break;
        await view.locator('#FullScreenClick').dispatchEvent('click');
      }
      await frame.waitForFunction(matches, step.text, { timeout: 10000 });
      break;
    }
    case 'style': {
      const actual = await element().evaluate((el, key) => getComputedStyle(el).getPropertyValue(key), step.property);
      if (step.value !== undefined && actual !== step.value) throw new Error('Actual style: ' + actual);
      return actual;
    }
    case 'screenshot': await page.screenshot({ path: step.path }); return step.path;
    case 'preferences':
      if (target !== 'editor') throw new Error('Preferences require editor run');
      return preferences(page, step.values);
    default: throw new Error('Unknown browser action: ' + step.action);
  }
}

async function preferences(page, patch) {
  // Have Terre hydrate and persist its real store before reading the schema.
  await page.waitForFunction(() => Boolean(localStorage.getItem('editor-storage')), null, { timeout: 10000 });
  const result = await page.evaluate(patch => {
    const data = JSON.parse(localStorage.getItem('editor-storage'));
    if (patch) {
      for (const [key, value] of Object.entries(patch)) {
        if (!Object.hasOwn(data.state, key) || typeof value !== typeof data.state[key] ||
            Array.isArray(value) !== Array.isArray(data.state[key]) || value === null) throw new Error('Invalid editor preference: ' + key);
      }
      Object.assign(data.state, patch);
      localStorage.setItem('editor-storage', JSON.stringify(data));
    }
    return data.state;
  }, patch);
  if (patch) await page.reload();
  return result;
}

module.exports = { runBrowser };

/** Shared offline Playwright fixture. Uses a disposable profile and CPU rendering. */
const { existsSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createRequire } = require('node:module');
const assert = require('node:assert/strict');

function resolvePackage(name) {
  try { return require(name); }
  catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') throw err;
    const root = path.resolve(process.execPath, '../../node_modules');
    return createRequire(path.join(root, 'index.cjs'))(name);
  }
}

async function browserTest(file, test, { width = 1440, height = 920, locale = 'zh-CN' } = {}) {
  const { chromium } = resolvePackage('playwright');
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const executablePath = process.env.TEST_BROWSER || (existsSync(edge) ? edge : undefined);
  const browser = await chromium.launch({
    headless: true, executablePath,
    args: ['--disable-gpu', '--disable-background-networking', '--disable-sync', '--no-first-run'],
  });
  try {
    const context = await browser.newContext({ viewport: { width, height }, locale, acceptDownloads: true });
    const errors = [];
    await context.route(/^https?:/, route => {
      errors.push('Unexpected network request: ' + route.request().url());
      return route.abort();
    });
    context.on('weberror', event => errors.push(String(event.error())));
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const url = pathToFileURL(path.resolve(file)).href;
    await page.goto(url);
    await test(page, context, url);
    assert.deepEqual(errors, [], 'Unexpected browser errors or network access');
    await context.close();
  } finally {
    await browser.close();
  }
}

module.exports = { browserTest, resolvePackage };
if (require.main === module) {
  browserTest('README.md', async page => {
    console.log('Offline browser ready:', page.context().browser().version());
  }).catch(e => { console.error(e); process.exitCode = 1; });
}

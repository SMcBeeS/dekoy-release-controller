'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

// Keep the updater in independent assets, rather than a diff against app.js.
function addAsset(html, before, fragment) {
  const hits = [...html.matchAll(before)];
  assert.equal(hits.length, 1, 'Changed desktop HTML integration point: ' + before);
  const i = hits[0].index;
  return html.slice(0, i) + fragment + '\n' + html.slice(i);
}
function adaptHtml(html) {
  assert(!/http-equiv\s*=\s*["']content-security-policy/i.test(html), 'Review new upstream policy before desktop packaging');
  html = addAsset(html, /<\/head\s*>/gi, '<link rel="stylesheet" href="desktop-settings.css">');
  html = addAsset(html, /<\/body\s*>/gi, '<script src="desktop-settings.js"></script>');
  return html;
}
function stage(root, output) {
  assert(!fs.existsSync(output), 'Use a fresh staging directory');
  assert(fs.statSync(root).isDirectory(), 'Missing source directory');
  const html = adaptHtml(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  fs.mkdirSync(output);
  fs.writeFileSync(path.join(output, 'index.html'), html, { flag: 'wx' });
  for (const file of ['desktop-settings.js', 'desktop-settings.css']) {
    fs.copyFileSync(path.join(__dirname, file), path.join(output, file), fs.constants.COPYFILE_EXCL);
  }
}
module.exports = {adaptHtml,stage};
if (require.main === module) {
  assert.equal(process.argv.length, 4, 'Usage: node stage-settings.cjs <public checkout> <new output directory>');
  stage(path.resolve(process.argv[2]),path.resolve(process.argv[3]));
}

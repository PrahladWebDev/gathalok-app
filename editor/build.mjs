// Makes src/editor/editorHtml.js, the editor page that the app carries with it.
// You only need this after the website's editor has changed:
//   node editor/build.mjs ../gathalok/frontend       (run "npm install" in that folder first)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)); const site = resolve(process.argv[2] || '../gathalok/frontend');
if (!existsSync(join(site, 'node_modules/@tiptap/core'))) { console.error(`The website was not found in ${site}, or "npm install" was not run there.`); process.exit(1); }
const out = mkdtempSync(join(tmpdir(), 'gl-editor-'));
const conf = join(out, 'run.mjs');
writeFileSync(conf, `
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
const site = ${JSON.stringify(site)}; const here = ${JSON.stringify(here)};
await build({
  entryPoints: [here + '/main.jsx'], outfile: ${JSON.stringify(join(out, 'editor.js'))}, bundle: true, minify: true, format: 'iife', target: ['chrome89', 'safari15'], jsx: 'transform',
  loader: { '.js': 'jsx' }, define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: [site + '/node_modules'], legalComments: 'none', logLevel: 'error',
  plugins: [{ name: 'app', setup(b) {
    b.onResolve({ filter: /^@site\\// }, (a) => b.resolve(site + '/src/' + a.path.slice(6), { resolveDir: site, kind: a.kind }));
    b.onResolve({ filter: /^react-hot-toast$/ }, () => ({ path: here + '/shims/toast.js' }));
    b.onResolve({ filter: /^\\.\\/api$/ }, (a) => (a.importer.endsWith('uploadImage.js') ? { path: here + '/shims/api.js' } : null));
    b.onLoad({ filter: /src[\\\\/]index\\.css$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8').replace(/@import[^;]+;[^;]*;?[^\\n]*\\n/, '\\n'), loader: 'css' }));   // no web fonts: the editor must open at once
    b.onLoad({ filter: /StoryEditor\\.css$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8').replace(/\\.se-fig\\[data-align=left\\], \\.se-fig\\[data-align=right\\] \\{ float: none; width: 100% !important; margin: 1\\.5em 0; \\}/, ''), loader: 'css' }));   // the app puts text beside pictures on a phone too
  } }],
});
`);
const env = { ...process.env, npm_config_yes: 'true' };
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['init', '-y'], { cwd: out, stdio: 'ignore', env, shell: process.platform === 'win32' });
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', 'esbuild@0.25', '--no-audit', '--no-fund'], { cwd: out, stdio: 'ignore', env, shell: process.platform === 'win32' });
execFileSync(process.execPath, [conf], { cwd: out, stdio: 'inherit' });
const js = readFileSync(join(out, 'editor.js'), 'utf8').replace(/<\/script/gi, '<\\/script'); const css = readFileSync(join(out, 'editor.css'), 'utf8');
const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`;
writeFileSync(resolve(here, '../src/editor/editorHtml.js'), `// Made by editor/build.mjs from the website's editor. Do not change it by hand.\nexport default ${JSON.stringify(page).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n`);
rmSync(out, { recursive: true, force: true });
console.log(`Done: ${(page.length / 1024).toFixed(0)} KB`);

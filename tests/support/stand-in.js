// Plays the internet for the browser tests. Both browsers send everything through this proxy,
// so the real venice.ai is never contacted. It answers for Venice, for the sites that previews
// load their libraries from, for GitHub Pages, where the page in app/ is, and for GitHub itself.
const { execFileSync } = require('child_process');
const { createHash } = require('crypto');
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const { FIRST_LINK } = require('../snippets/links');

const ROOT = path.join(__dirname, '..', '..');
const MODULES = path.join(ROOT, 'node_modules');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

const VENICE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Venice (stand-in)</title>
<style>
  body { margin: 0; height: 100vh; display: flex; flex-direction: column; background: #0f1216; color: #e8e6e0; font: 17px/1.5 sans-serif; }
  #chat { flex: 1; overflow: auto; padding: 16px 16px 40px 60px; }
  #box { height: 80px; margin-bottom: 48px; padding: 16px; border: 1px solid #2a2f36; border-radius: 16px; }
  textarea { width: 100%; height: 28px; resize: none; }
</style>
</head>
<body><main id="chat"></main><div id="box"><textarea placeholder="Ask a question privately..."></textarea></div></body>
</html>`;

// Says that it arrived, and nags like the real one does.
const TAILWIND = "document.documentElement.dataset.tailwind = 'loaded'; console.warn('cdn.tailwindcss.com should not be used in production.');";

// Programs that have a short link. The first one is on the page's own site. The tests save others,
// and like the real site, this one doesn't have those right away. GitHub does.
const OLD = 'snow-globe';
const programs = new Map([[OLD, FIRST_LINK]]);
const missing = new Set(); // names that somebody asked for too early
const REPO = 'keepromancing/venice-sandbox';

function gitHub({ host, pathname, searchParams }, request, send) {
  if (host === 'raw.githubusercontent.com') {
    const [, name] = new RegExp(`^/${REPO}/main/app/programs/([\\w-]+)\\.txt$`).exec(pathname) || [];
    // GitHub remembers for a minute that a file wasn't there. For a test, that's forever.
    if (!programs.has(name)) missing.add(name);
    if (!missing.has(name)) return send('text/plain', programs.get(name));
  }
  if (host === 'api.github.com' && pathname === `/repos/${REPO}/contents/app/programs`) {
    const list = Array.from(programs, ([name, text]) => ({ name: `${name}.txt`, sha: createHash('sha1').update(`blob ${text.length}\0${text}`).digest('hex') }));
    return send('application/json', JSON.stringify(list));
  }
  if (host !== 'github.com' || pathname !== `/${REPO}/new/main`) return send();
  // The form for a new file, and what its button does
  if (request.method === 'GET') {
    return send('text/html', `<form method="post"><input name="file" value="${searchParams.get('filename')}"><textarea name="text">${searchParams.get('value') || ''}</textarea><button>Commit changes</button></form>`);
  }
  let body = '';
  request.on('data', (part) => { body += part; }).on('end', () => {
    const form = new URLSearchParams(body);
    const [, name] = /^app\/programs\/([\w-]+)\.txt$/.exec(form.get('file')) || [];
    if (!name || programs.has(name)) return send('text/html', 'A file with the same name already exists.');
    programs.set(name, form.get('text'));
    return send('text/html', 'Saved');
  });
  return undefined;
}

function answer(request, response) {
  const { host } = request.headers;
  const send = (type, body) => response.writeHead(type ? 200 : 404, { 'content-type': type || 'text/plain', 'access-control-allow-origin': '*' }).end(body);
  if (request.url.length > 8000) return response.writeHead(414).end();
  if (host === 'venice.ai') return send('text/html', VENICE);
  if (host === 'cdn.tailwindcss.com') return send('text/javascript', TAILWIND);
  if (/(?:^|\.)github(?:usercontent)?\.com$/.test(host)) return gitHub(new URL(request.url, `https://${host}`), request, send);
  if (host === 'keepromancing.github.io' && request.url === `/venice-sandbox/app/programs/${OLD}.txt`) return send('text/plain', FIRST_LINK);
  const [, own] = /^\/venice-sandbox\/((?:app\/)?[\w.-]*)(?:\?.*)?$/.exec(request.url) || [];
  if (host === 'keepromancing.github.io' && own !== undefined) {
    const file = path.join(ROOT, own.endsWith('/') ? `${own}index.html` : own);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return send(TYPES[path.extname(file)] || 'text/plain', fs.readFileSync(file));
  }
  if (request.url === '/a-slow-library') return setTimeout(() => send('text/javascript', 'window.library = true;'), 7000);
  // unpkg.com/react@18.3.1/umd/… comes from node_modules, if exactly that version is installed.
  const [, name, version, file] = /^\/((?:@[^/]+\/)?[^/@]+)@([\d.]+)\/([\w./-]+)$/.exec(request.url) || [];
  if (host === 'unpkg.com' && name && !file.includes('..')) {
    const folder = path.join(MODULES, name);
    try {
      const installed = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8')).version;
      if (installed === version) return send('text/javascript', fs.readFileSync(path.join(folder, file)));
    } catch { /* not here, then */ }
  }
  return send();
}

// A certificate that only lives as long as this process. The browsers are told not to mind.
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stand-in-'));
const [key, cert] = ['key.pem', 'cert.pem'].map((name) => path.join(folder, name));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=stand-in', '-keyout', key, '-out', cert], { stdio: 'ignore' });
const sites = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, answer);
fs.rmSync(folder, { recursive: true });

const proxy = http.createServer((request, response) => response.writeHead(204).end());
proxy.on('connect', (request, socket) => {
  socket.on('error', () => socket.destroy());
  socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
  sites.emit('connection', socket);
});
proxy.listen(Number(process.env.PORT), '127.0.0.1');

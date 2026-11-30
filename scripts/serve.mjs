import http from 'node:http';
import { createReadStream, watch } from 'node:fs';
import { stat, readFile, mkdir, copyFile, unlink } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import './build.mjs';

const root = path.resolve('dist'),
  port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const server = http.createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405).end();
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/__dev/events') {
      if (req.method === 'HEAD') {
        res.writeHead(200).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write('retry: 1000\n\n: connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (pathname === '/__dev/live-reload.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : liveReloadClient);
      return;
    }
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    const relative = path.relative(root, file);
    const rootFile = [
      'index.html',
      'styles.css',
      'app.js',
      'video-player.js',
      'desktop.js',
      'config.json',
    ].includes(relative);
    const mediaFile =
      relative.startsWith('assets' + path.sep) &&
      relative.split(path.sep).every((part) => !part.startsWith('.')) &&
      Object.hasOwn(types, path.extname(file).toLowerCase());
    if (!file.startsWith(root + path.sep) || (!rootFile && !mediaFile)) {
      res.writeHead(404).end('Not found');
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader(
      'Content-Type',
      types[path.extname(file).toLowerCase()] || 'application/octet-stream',
    );
    res.setHeader('Cache-Control', 'no-store');
    if (relative === 'index.html') {
      const html = (await readFile(file, 'utf8')).replace(
        '</body>',
        '<script src="/__dev/live-reload.js" defer></script></body>',
      );
      res.setHeader('Content-Length', Buffer.byteLength(html));
      res.end(req.method === 'HEAD' ? undefined : html);
      return;
    }
    res.setHeader('Accept-Ranges', 'bytes');
    let start = 0,
      end = info.size - 1;
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (match && (match[1] || match[2])) {
        start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2]));
        end = match[1] && match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
      } else start = info.size;
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start > end ||
        start >= info.size
      ) {
        res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
        return;
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
    }
    res.setHeader('Content-Length', Math.max(0, end - start + 1));
    if (req.method === 'HEAD' || !info.size) {
      res.end();
      return;
    }
    const stream = createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

const sourceFiles = new Set([
  'index.html',
  'styles.css',
  'app.js',
  'video-player.js',
  'desktop.js',
  'config.json',
]);
const clients = new Set();
const pending = new Set();
let timer;
let updating = false;
let rebuildingMedia = false;
let buildProcess;
let stopping = false;
const liveReloadClient = `(() => {
  const events = new EventSource('/__dev/events');
  events.addEventListener('reload', (event) => {
    if (event.data === 'css') {
      document.querySelectorAll('link[rel="stylesheet"]').forEach((current) => {
        const replacement = current.cloneNode();
        const url = new URL(current.href);
        url.searchParams.set('__dev', Date.now());
        replacement.href = url.href;
        replacement.onload = () => current.remove();
        replacement.onerror = () => replacement.remove();
        current.after(replacement);
      });
    } else location.reload();
  });
})();`;

function notify(kind) {
  for (const client of clients) client.write(`event: reload\ndata: ${kind}\n\n`);
}

function isCameraOriginal(file) {
  return /^assets\/(photos\/|videos\/(hero|home-movies)\/)/.test(file);
}

function schedule(file) {
  if (stopping) return;
  const normalized = file.replaceAll('\\', '/');
  if (
    sourceFiles.has(normalized) ||
    isCameraOriginal(normalized) ||
    (normalized.startsWith('assets/') &&
      Object.hasOwn(types, path.extname(normalized).toLowerCase()))
  ) {
    // The photo/video pipeline writes generated assets itself; those writes must not trigger a loop.
    if (rebuildingMedia && !isCameraOriginal(normalized) && normalized.startsWith('assets/'))
      return;
    pending.add(normalized);
    clearTimeout(timer);
    timer = setTimeout(flush, 150);
  }
}

async function flush() {
  if (updating || stopping || !pending.size) return;
  updating = true;
  const changed = [...pending];
  pending.clear();
  try {
    if (changed.some(isCameraOriginal)) {
      rebuildingMedia = true;
      console.log('Media changed; rebuilding preview�');
      await new Promise((resolve, reject) => {
        buildProcess = spawn(process.execPath, ['scripts/build.mjs'], {
          stdio: 'inherit',
          windowsHide: true,
        });
        buildProcess.once('error', reject);
        buildProcess.once('exit', (code) =>
          code === 0 ? resolve() : reject(Error(`Build exited with code ${code}`)),
        );
      });
    } else {
      for (const file of changed) {
        const destination = path.resolve(root, file);
        if (!destination.startsWith(root + path.sep)) throw Error('Invalid preview asset path');
        await mkdir(path.dirname(destination), { recursive: true });
        try {
          await copyFile(file, destination);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
          await unlink(destination).catch((error) => {
            if (error.code !== 'ENOENT') throw error;
          });
        }
      }
    }
    if (!stopping) {
      notify(changed.every((file) => file === 'styles.css') ? 'css' : 'page');
      console.log(`Preview updated: ${changed.join(', ')}`);
    }
  } catch (error) {
    console.error('Preview update failed; fix the file and save again:', error.message);
  } finally {
    updating = false;
    rebuildingMedia = false;
    buildProcess = undefined;
    if (pending.size && !stopping) timer = setTimeout(flush, 150);
  }
}

const watchers = [
  watch('.', (event, file) => {
    if (file && sourceFiles.has(String(file))) schedule(String(file));
  }),
  watch('assets', { recursive: true }, (event, file) => {
    if (file) schedule(`assets/${String(file)}`);
  }),
];
for (const watcher of watchers)
  watcher.on('error', (error) => console.error('File watcher error:', error.message));
const heartbeat = setInterval(() => {
  for (const client of clients) client.write(': keepalive\n\n');
}, 20000);
heartbeat.unref();

function shutdown() {
  stopping = true;
  clearTimeout(timer);
  clearInterval(heartbeat);
  for (const watcher of watchers) watcher.close();
  for (const client of clients) client.end();
  buildProcess?.kill();
  server.close();
  server.closeAllConnections();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Stop the other preview with Ctrl+C, then run npm run dev again, or choose another PORT.`
      : error.message,
  );
  shutdown();
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Preview: http://localhost:${port}`);
  console.log('Live reload enabled. Save HTML, CSS, JavaScript or media to update the preview.');
});

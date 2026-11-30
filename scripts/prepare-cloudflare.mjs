import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(path.join(root, 'cloudflare.json'), 'utf8'));
const mediaOrigin = new URL(config.mediaOrigin);
if (mediaOrigin.protocol !== 'https:' || mediaOrigin.pathname !== '/')
  throw Error('mediaOrigin must be an HTTPS origin');
const output = path.join(root, 'dist-cloudflare');
if (path.dirname(output) !== root) throw Error('Invalid build directory');
await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, 'assets'), { recursive: true });
for (const file of [
  'index.html',
  'styles.css',
  'app.js',
  'video-player.js',
  'desktop.js',
  'config.json',
]) {
  await cp(path.join(root, 'dist', file), path.join(output, file));
}
for (const file of ['gallery.js', 'videos.js', 'favicon.png', 'social-preview.jpg'])
  await cp(path.join(root, 'dist/assets', file), path.join(output, 'assets', file));
await cp(path.join(root, 'dist/assets/video-posters'), path.join(output, 'assets/video-posters'), {
  recursive: true,
});
await cp(path.join(root, 'dist/assets/optimized'), path.join(output, 'assets/optimized'), {
  recursive: true,
});
await cp(path.join(root, 'dist/assets/fonts'), path.join(output, 'assets/fonts'), {
  recursive: true,
});
const csp = `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https://images.unsplash.com data:; media-src 'self' ${mediaOrigin.origin}; connect-src 'self' https://*.execute-api.us-west-2.amazonaws.com https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
await writeFile(
  path.join(output, '_headers'),
  `/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Strict-Transport-Security: max-age=31536000\n  Cache-Control: public,max-age=0,must-revalidate\n`,
);
await writeFile(
  path.join(output, '_redirects'),
  `/assets/videos/* ${mediaOrigin.origin}/assets/videos/:splat 302\n`,
);

let count = 0;
async function verify(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, item.name);
    if (item.isDirectory()) await verify(file);
    else {
      count++;
      if ((await stat(file)).size > 25 * 1024 * 1024)
        throw Error(`Cloudflare Pages file exceeds 25 MiB: ${file}`);
    }
  }
}
await verify(output);
if (count > 20000) throw Error('Cloudflare Pages file count exceeds the Free plan limit');
console.log(
  `Cloudflare Pages build: ${count} files in dist-cloudflare/. Videos remain on ${mediaOrigin.hostname}.`,
);

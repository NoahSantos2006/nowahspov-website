import { prepareMediaSources } from './media-source.mjs';
import { syncMedia } from './sync-media.mjs';
import { syncVideos } from './sync-videos.mjs';
import { mkdir, copyFile, cp, rm } from 'node:fs/promises';
import path from 'node:path';
const sources = await prepareMediaSources();
await syncMedia(sources.photoSource);
const { artifacts } = await syncVideos(process.cwd(), sources.videoSourceRoot);
await mkdir('dist', { recursive: true });
const outputRoot = path.resolve('dist');
const generatedAssets = path.resolve('dist/assets');
if (path.dirname(generatedAssets) !== outputRoot) throw Error('Refusing to clean outside dist');
await rm(generatedAssets, { recursive: true, force: true });
for (const file of [
  'index.html',
  'styles.css',
  'app.js',
  'video-player.js',
  'desktop.js',
  'config.json',
])
  await copyFile(file, `dist/${file}`);
await mkdir('dist/assets', { recursive: true });
for (const file of ['gallery.js', 'videos.js', 'favicon.png', 'social-preview.jpg'])
  await copyFile(`assets/${file}`, `dist/assets/${file}`);
await cp('assets/optimized', 'dist/assets/optimized', { recursive: true });
await mkdir('dist/assets/videos', { recursive: true });
await mkdir('dist/assets/video-posters', { recursive: true });
for (const { source, destination } of artifacts) {
  const output = path.join('dist', destination);
  await mkdir(path.dirname(output), { recursive: true });
  await copyFile(source, output);
}
console.log('Website built with optimized photos and browser-ready videos; originals excluded.');

await cp('assets/fonts', 'dist/assets/fonts', { recursive: true });

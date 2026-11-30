import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const supported = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;
const pipelineVersion = 'h264-aac-1080p-crf22-v1';

export async function discoverVideos(root) {
  const library = {};
  for (const folder of ['hero', 'home-movies']) {
    const directory = path.join(root, 'assets/videos', folder);
    await mkdir(directory, { recursive: true });
    const entries = await readdir(directory, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && supported.test(entry.name))
      .map((entry) => entry.name)
      .sort(
        (a, b) =>
          a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }) || a.localeCompare(b),
      );
    library[folder] = files;
  }
  return library;
}

function run(program, args) {
  const result = spawnSync(program, args, { encoding: 'utf8', windowsHide: true });
  if (result.error || result.status !== 0) {
    throw Error(
      `${program} failed. Install FFmpeg (including ffprobe), or set FFMPEG_BIN and FFPROBE_BIN.\n${result.error?.message || result.stderr?.slice(-2000) || ''}`,
    );
  }
  return result.stdout;
}

async function fingerprint(file, silent = false) {
  const hash = createHash('sha256').update(pipelineVersion);
  if (silent) hash.update('\0silent-hero-v1');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex').slice(0, 16);
}

export async function syncVideos(root = process.cwd(), sourceRoot = root) {
  const discovered = await discoverVideos(sourceRoot);
  if (discovered.hero.length > 5) {
    console.warn(
      `Hero shows the first 5 videos in filename order; ${discovered.hero.length - 5} additional hero file(s) are not featured.`,
    );
  }
  const ffmpeg = process.env.FFMPEG_BIN || 'ffmpeg';
  const ffprobe = process.env.FFPROBE_BIN || 'ffprobe';
  const cache = path.join(root, '.video-cache');
  await mkdir(cache, { recursive: true });
  const library = { hero: [], homeMovies: [] };
  const artifacts = [];
  for (const folder of ['hero', 'home-movies']) {
    const selected = folder === 'hero' ? discovered[folder].slice(0, 5) : discovered[folder];
    for (const filename of selected) {
      const source = path.join(sourceRoot, 'assets/videos', folder, filename);
      const silent = folder === 'hero';
      const hash = await fingerprint(source, silent);
      const slug =
        path
          .parse(filename)
          .name.normalize('NFKD')
          .replace(/[^a-zA-Z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .toLowerCase() || 'video';
      const id = `${slug}-${hash}`;
      const encoded = path.join(cache, `${hash}.mp4`);
      const posterFile = path.join(cache, `${hash}.jpg`);
      const detailsFile = path.join(cache, `${hash}.json`);
      let details;
      try {
        details = JSON.parse(await readFile(detailsFile, 'utf8'));
        if (
          !(await stat(encoded)).size ||
          !(await stat(posterFile)).size ||
          !details.duration ||
          (silent && details.hasAudio !== false)
        )
          details = null;
      } catch {
        details = null;
      }
      if (!details) {
        console.log(`Preparing ${folder}/${filename} for web playback...`);
        run(ffmpeg, [
          '-hide_banner',
          '-loglevel',
          'error',
          '-nostdin',
          '-y',
          '-i',
          source,
          '-map',
          '0:v:0',
          ...(silent ? ['-an'] : ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', '160k']),
          '-vf',
          "scale=w='min(1920,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '22',
          '-maxrate',
          '6M',
          '-bufsize',
          '12M',
          '-pix_fmt',
          'yuv420p',
          '-map_metadata',
          '-1',
          '-movflags',
          '+faststart',
          encoded,
        ]);
        const probe = JSON.parse(
          run(ffprobe, [
            '-v',
            'error',
            '-show_entries',
            'format=duration:stream=codec_type,width,height',
            '-of',
            'json',
            encoded,
          ]),
        );
        const video = probe.streams.find((stream) => stream.codec_type === 'video');
        details = {
          duration: Number(probe.format.duration),
          width: video?.width,
          height: video?.height,
          hasAudio: probe.streams.some((stream) => stream.codec_type === 'audio'),
        };
        if (silent && details.hasAudio) throw Error('Featured video must have no audio track');
        if (
          !Number.isFinite(details.duration) ||
          details.duration <= 0 ||
          !details.width ||
          !details.height
        )
          throw Error(`Invalid video: ${filename}`);
        run(ffmpeg, [
          '-hide_banner',
          '-loglevel',
          'error',
          '-nostdin',
          '-y',
          '-ss',
          String(Math.min(1, details.duration / 4)),
          '-i',
          encoded,
          '-frames:v',
          '1',
          '-vf',
          "scale=w='min(960,iw)':h=-2",
          '-q:v',
          '3',
          posterFile,
        ]);
        // Write the cache marker last so an interrupted conversion is retried.
        await writeFile(detailsFile, JSON.stringify(details));
      }
      const src = `assets/videos/${folder}/${id}.mp4`;
      const poster = `assets/video-posters/${folder}/${id}.jpg`;
      const title =
        path
          .parse(filename)
          .name.replace(/^\d+[-_ ]+/, '')
          .replace(/[-_]+/g, ' ')
          .trim() || 'Home movie';
      library[folder === 'hero' ? 'hero' : 'homeMovies'].push({
        id,
        title,
        filename,
        src,
        poster,
        ...details,
      });
      artifacts.push(
        { source: encoded, destination: src },
        { source: posterFile, destination: poster },
      );
    }
  }
  // Escape script delimiters in user-supplied filenames without interpreting HTML.
  const json = JSON.stringify(library)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  await writeFile(path.join(root, 'assets/videos.js'), `window.NOWAHSPOV_VIDEOS = ${json};\n`);
  console.log(
    `Video library: ${library.hero.length} featured, ${library.homeMovies.length} home movies.`,
  );
  return { library, artifacts };
}

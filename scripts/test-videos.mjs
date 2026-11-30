import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { discoverVideos, syncVideos } from './sync-videos.mjs';

const sandbox = await mkdtemp(path.join(os.tmpdir(), 'nowahspov-video-test-'));
try {
  const empty = await syncVideos(sandbox);
  assert.deepEqual(empty.library, { hero: [], homeMovies: [] });
  const fixture = path.join(sandbox, 'camera.mov');
  const ffmpeg = process.env.FFMPEG_BIN || 'ffmpeg';
  const generated = spawnSync(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=64x48:rate=10:duration=0.5',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=220:duration=0.5',
      '-c:v',
      'mjpeg',
      '-c:a',
      'pcm_s16le',
      '-shortest',
      fixture,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  assert.equal(generated.status, 0, generated.stderr || generated.error?.message);
  const digest = createHash('sha256')
    .update(await readFile(fixture))
    .digest('hex');
  for (const name of [
    '10-last.MOV',
    '02-second.MOV',
    '01-first.MOV',
    '03-third.MOV',
    '04-fourth.MOV',
    '05-fifth.MOV',
  ]) {
    await copyFile(fixture, path.join(sandbox, 'assets/videos/hero', name));
  }
  for (let i = 1; i <= 8; i++)
    await copyFile(
      fixture,
      path.join(sandbox, 'assets/videos/home-movies', `${i}-movie & friends.mov`),
    );
  await writeFile(path.join(sandbox, 'assets/videos/hero/ignore.txt'), 'not a video');
  await mkdir(path.join(sandbox, 'assets/videos/hero/nested'));
  await copyFile(fixture, path.join(sandbox, 'assets/videos/hero/nested/nested.mov'));
  const discovered = await discoverVideos(sandbox);
  assert.equal(discovered.hero.length, 6);
  assert.deepEqual(discovered.hero.slice(0, 2), ['01-first.MOV', '02-second.MOV']);
  const result = await syncVideos(sandbox);
  assert.equal(result.library.hero.length, 5, 'Hero must stop at five');
  assert.equal(
    result.library.homeMovies.length,
    8,
    'Home library must include clips beyond the first batch',
  );
  assert.deepEqual(
    result.library.hero.map((video) => video.title),
    ['first', 'second', 'third', 'fourth', 'fifth'],
  );
  for (const video of [...result.library.hero, ...result.library.homeMovies]) {
    assert.match(video.src, /^assets\/videos\/(hero|home-movies)\/[a-z0-9-]+\.mp4$/);
    assert.ok(video.duration > 0);
    assert.ok(video.width > 0 && video.height > 0);
    assert.ok(result.artifacts.find((artifact) => artifact.destination === video.poster));
  }
  const encoded = result.artifacts.find((artifact) => artifact.destination.endsWith('.mp4')).source;
  const ffprobe = process.env.FFPROBE_BIN || 'ffprobe';
  for (const [video, expectAudio] of [
    [result.library.hero[0], false],
    [result.library.homeMovies[0], true],
  ]) {
    const artifact = result.artifacts.find((artifact) => artifact.destination === video.src);
    const probed = spawnSync(
      ffprobe,
      ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', artifact.source],
      { encoding: 'utf8', windowsHide: true },
    );
    assert.equal(probed.status, 0, probed.stderr);
    const hasAudio = JSON.parse(probed.stdout).streams.some(
      (stream) => stream.codec_type === 'audio',
    );
    assert.equal(
      hasAudio,
      expectAudio,
      expectAudio ? 'Home movie must retain audio' : 'Featured video must have no audio track',
    );
  }
  assert.notEqual(
    result.library.hero[0].src.split('/').at(-1).split('-').at(-1),
    result.library.homeMovies[0].src.split('/').at(-1).split('-').at(-1),
    'The same source needs separate silent and audio-preserving cache entries',
  );
  const before = (await stat(encoded)).mtimeMs;
  await syncVideos(sandbox);
  assert.equal(
    (await stat(encoded)).mtimeMs,
    before,
    'Unchanged media must use the conversion cache',
  );
  assert.equal(
    createHash('sha256')
      .update(await readFile(fixture))
      .digest('hex'),
    digest,
    'Source video must remain unchanged',
  );
  await unlink(path.join(sandbox, 'assets/videos/home-movies/8-movie & friends.mov'));
  const removed = await syncVideos(sandbox);
  assert.equal(
    removed.library.homeMovies.length,
    7,
    'Removed files must disappear from the generated library',
  );
  console.log(
    'PASS: real MOV conversion, posters, ordering, five-video cap, unlimited home discovery, cache reuse, source preservation and file removal.',
  );
} finally {
  const resolved = path.resolve(sandbox);
  const expectedPrefix = path.join(path.resolve(os.tmpdir()), 'nowahspov-video-test-');
  if (!resolved.startsWith(expectedPrefix))
    throw Error('Refusing to remove an unexpected test directory');
  await rm(resolved, { recursive: true, force: true });
}

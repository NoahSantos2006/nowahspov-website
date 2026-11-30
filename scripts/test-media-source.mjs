import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { prepareMediaSources } from './media-source.mjs';
import { discoverVideos, syncVideos } from './sync-videos.mjs';

const config = { bucket: 'test-originals-bucket', region: 'us-west-2', prefix: 'originals' };
const objects = [
  { Key: 'originals/photos/test.JPG', Size: 4 },
  { Key: 'originals/videos/hero/01.MOV', Size: 4 },
  { Key: 'originals/videos/home-movies/02.mp4', Size: 4 },
];
async function sandbox(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'nowahspov-source-test-'));
  t.after(async () => {
    const absolute = path.resolve(root);
    if (!absolute.startsWith(path.join(path.resolve(os.tmpdir()), 'nowahspov-source-test-')))
      throw Error('Unexpected test cleanup path');
    await rm(absolute, { recursive: true, force: true });
  });
  return root;
}

test('S3 downloads use a separate cache and never overwrite local originals', async (t) => {
  const root = await sandbox(t);
  await mkdir(path.join(root, 'assets/photos'), { recursive: true });
  const local = path.join(root, 'assets/photos/keep.JPG');
  await writeFile(local, 'local original');
  const calls = [];
  const sources = await prepareMediaSources(root, {
    mode: 's3',
    config,
    runAws: async (args) => {
      calls.push(args);
      if (args[0] === 's3api') return JSON.stringify(objects);
      const folder = args[2].split('originals/')[1];
      const object = objects.find(({ Key }) => Key.startsWith(`originals/${folder}`));
      await writeFile(path.join(args[3], path.basename(object.Key)), 'test');
      return '';
    },
  });
  assert.equal(await readFile(local, 'utf8'), 'local original');
  assert.equal(calls.length, 4);
  for (const args of calls.slice(1)) {
    assert.equal(args[0], 's3');
    assert.equal(args[1], 'sync');
    assert.ok(args[2].startsWith('s3://test-originals-bucket/originals/'));
    assert.ok(args[3].startsWith(path.join(root, '.s3-media-cache') + path.sep));
    assert.ok(args.includes('--delete'));
    assert.ok(args.includes('--exact-timestamps'));
  }
  assert.equal(await readFile(path.join(sources.photoSource, 'test.JPG'), 'utf8'), 'test');
  assert.deepEqual(await discoverVideos(sources.videoSourceRoot), {
    hero: ['01.MOV'],
    'home-movies': ['02.mp4'],
  });
});

test('wrong folder layout stops before syncing or changing local media', async (t) => {
  const root = await sandbox(t);
  let calls = 0;
  await assert.rejects(
    prepareMediaSources(root, {
      mode: 's3',
      config,
      runAws: () => {
        calls++;
        return JSON.stringify([{ Key: 'photos/wrong.jpg', Size: 1 }]);
      },
    }),
    /layout is incomplete/,
  );
  assert.equal(calls, 1);
  await assert.rejects(stat(path.join(root, '.s3-media-cache')), { code: 'ENOENT' });
});

test('AWS failure propagates instead of using preserved local originals', async (t) => {
  const root = await sandbox(t);
  await assert.rejects(
    prepareMediaSources(root, {
      mode: 's3',
      config,
      runAws: () => {
        throw Error('Expired session');
      },
    }),
    /Expired session/,
  );
});

test('intentional local mode requires no AWS calls or configuration', async (t) => {
  const root = await sandbox(t);
  const sources = await prepareMediaSources(root, {
    mode: 'local',
    runAws: () => {
      throw Error('Unexpected AWS call');
    },
  });
  assert.equal(sources.photoSource, path.join(root, 'assets/photos'));
  assert.equal(sources.videoSourceRoot, root);
});

test('video build discovers the selected source instead of project originals', async (t) => {
  const root = await sandbox(t);
  const source = path.join(root, 'remote-cache');
  await mkdir(path.join(root, 'assets/videos/hero'), { recursive: true });
  await writeFile(path.join(root, 'assets/videos/hero/not-a-real-video.MOV'), 'local');
  const result = await syncVideos(root, source);
  assert.deepEqual(result.library, { hero: [], homeMovies: [] });
});

test('flat S3 video uploads map to featured videos without requiring home movies', async (t) => {
  const root = await sandbox(t);
  const calls = [];
  const flatObjects = [
    { Key: 'originals/photos/cloud.JPG', Size: 4 },
    { Key: 'originals/videos/01 - sunsetz.mp4', Size: 4 },
  ];
  const sources = await prepareMediaSources(root, {
    mode: 's3',
    config: { ...config, folders: { hero: 'videos' } },
    runAws: async (args) => {
      calls.push(args);
      if (args[0] === 's3api') return JSON.stringify(flatObjects);
      if (args[2].endsWith('/photos/')) await writeFile(path.join(args[3], 'cloud.JPG'), 'test');
      if (args[2].endsWith('/videos/'))
        await writeFile(path.join(args[3], '01 - sunsetz.mp4'), 'test');
      return '';
    },
  });
  assert.deepEqual(await discoverVideos(sources.videoSourceRoot), {
    hero: ['01 - sunsetz.mp4'],
    'home-movies': [],
  });
  assert.equal(calls[2][2], 's3://test-originals-bucket/originals/videos/');
  assert.ok(
    calls[2].includes('*/*'),
    'Nested home movies must not also download into the featured cache',
  );
});

test('invalid remote folder mapping is rejected before any AWS operation', async (t) => {
  const root = await sandbox(t);
  await assert.rejects(
    prepareMediaSources(root, {
      mode: 's3',
      config: { ...config, folders: { hero: '../videos' } },
      runAws: () => {
        throw Error('Unexpected AWS call');
      },
    }),
    /Invalid S3 media folder mapping/,
  );
});

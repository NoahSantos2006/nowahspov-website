import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, mkdir, readFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const photoPattern = /\.(jpe?g|png|webp|avif)$/i;
const videoPattern = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;

function awsExecutable() {
  if (process.platform !== 'win32') return 'aws';
  for (const base of [process.env.LOCALAPPDATA, process.env.ProgramFiles]) {
    if (!base) continue;
    const candidate = path.join(
      base,
      base === process.env.LOCALAPPDATA
        ? 'Programs/Amazon/AWSCLIV2/aws.exe'
        : 'Amazon/AWSCLIV2/aws.exe',
    );
    if (existsSync(candidate)) return candidate;
  }
  return 'aws';
}

function runAws(args) {
  const result = spawnSync(awsExecutable(), args, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, AWS_PAGER: '', AWS_CLI_AUTO_PROMPT: 'off' },
  });
  if (result.error || result.status !== 0) {
    throw Error(
      `Could not read original media from S3. ${result.error?.message || result.stderr?.trim() || 'AWS CLI failed.'} No local-original fallback was used.`,
    );
  }
  return result.stdout;
}

// AWS sync may delete stale files ONLY inside this dedicated, ignored cache.
async function prepareCache(root, cacheRoot) {
  const base = path.join(root, '.s3-media-cache');
  if (path.dirname(cacheRoot) !== base || path.dirname(base) !== root)
    throw Error('Refusing to sync outside the S3 media cache');
  for (const directory of [
    base,
    cacheRoot,
    path.join(cacheRoot, 'assets'),
    path.join(cacheRoot, 'assets/photos'),
    path.join(cacheRoot, 'assets/videos'),
    path.join(cacheRoot, 'assets/videos/hero'),
    path.join(cacheRoot, 'assets/videos/home-movies'),
  ]) {
    await mkdir(directory, { recursive: true });
    if ((await lstat(directory)).isSymbolicLink())
      throw Error('S3 cache cannot contain directory links');
    const resolved = await realpath(directory);
    if (!resolved.startsWith(root + path.sep)) throw Error('S3 cache resolves outside the project');
  }
}

export async function prepareMediaSources(root = process.cwd(), options = {}) {
  root = await realpath(root);
  const mode = options.mode ?? process.env.MEDIA_SOURCE ?? 's3';
  if (mode === 'local')
    return { photoSource: path.join(root, 'assets/photos'), videoSourceRoot: root };
  if (mode !== 's3') throw Error('MEDIA_SOURCE must be s3 or local');
  const config =
    options.config ?? JSON.parse(await readFile(path.join(root, 'media-source.json'), 'utf8'));
  const { bucket, region } = config;
  const prefix = (config.prefix ?? 'originals').replace(/\/+$/, '');
  if (
    !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket ?? '') ||
    !/^[a-z0-9-]+$/.test(region ?? '') ||
    !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(prefix)
  )
    throw Error('Invalid S3 media bucket, region, or prefix');
  const folders = {
    photos: 'photos',
    hero: 'videos/hero',
    homeMovies: 'videos/home-movies',
    ...config.folders,
  };
  if (
    Object.values(folders).some(
      (folder) =>
        typeof folder !== 'string' || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(folder),
    )
  )
    throw Error('Invalid S3 media folder mapping');
  const profile = process.env.AWS_PROFILE || (!process.env.CI ? config.profile : undefined);
  const common = ['--region', region, '--no-cli-pager', ...(profile ? ['--profile', profile] : [])];
  const run = options.runAws ?? runAws;
  // Verify the expected layout before touching the cache or generated gallery.
  const listing =
    JSON.parse(
      await run([
        's3api',
        'list-objects-v2',
        '--bucket',
        bucket,
        '--prefix',
        `${prefix}/`,
        '--query',
        'Contents[].{Key:Key,Size:Size}',
        '--output',
        'json',
        ...common,
      ]),
    ) ?? [];
  const count = (folder, pattern) =>
    listing.filter(({ Key, Size }) => {
      const start = `${prefix}/${folder}/`;
      return (
        Size > 0 &&
        Key.startsWith(start) &&
        !Key.slice(start.length).includes('/') &&
        pattern.test(Key)
      );
    }).length;
  const counts = {
    photos: count(folders.photos, photoPattern),
    hero: count(folders.hero, videoPattern),
    homeMovies: count(folders.homeMovies, videoPattern),
  };
  if (!counts.photos || !(counts.hero + counts.homeMovies)) {
    throw Error(
      `S3 originals layout is incomplete: ${counts.photos} photos, ${counts.hero} hero videos, ${counts.homeMovies} home movies. Check ${prefix}/${folders.photos}/, ${prefix}/${folders.hero}/, and ${prefix}/${folders.homeMovies}/. Build stopped before changing generated media.`,
    );
  }
  const id = createHash('sha256')
    .update(JSON.stringify({ bucket, prefix, folders }))
    .digest('hex')
    .slice(0, 16);
  const cacheRoot = path.join(root, '.s3-media-cache', id);
  await prepareCache(root, cacheRoot);
  for (const [group, localFolder] of [
    ['photos', 'photos'],
    ['hero', 'videos/hero'],
    ['homeMovies', 'videos/home-movies'],
  ]) {
    const folder = folders[group];
    const destination = path.join(cacheRoot, 'assets', localFolder);
    await run([
      's3',
      'sync',
      `s3://${bucket}/${prefix}/${folder}/`,
      destination,
      '--delete',
      '--exclude',
      '*/*',
      '--exact-timestamps',
      '--no-follow-symlinks',
      '--only-show-errors',
      ...common,
    ]);
  }
  console.log(
    `S3 originals ready: ${counts.photos} photos, ${counts.hero} featured videos, ${counts.homeMovies} home movies.`,
  );
  return { photoSource: path.join(cacheRoot, 'assets/photos'), videoSourceRoot: cacheRoot };
}

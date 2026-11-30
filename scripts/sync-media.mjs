import { spawnSync } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export async function syncMedia(source = path.resolve('assets/photos')) {
  const names = await readdir(source);
  const originals = names.filter((name) => /\.(jpe?g|png|webp|avif)$/i.test(name));
  // CI uses committed, already optimized media: camera originals intentionally stay local.
  if (process.env.CI && !originals.length && source === path.resolve('assets/photos')) {
    await readFile('assets/gallery.js', 'utf8');
    console.log('CI: using the committed optimized photo collection.');
    return;
  }
  const candidates = [
    process.env.PYTHON_BIN,
    'python',
    'python3',
    path.join(os.homedir(), 'anaconda3', 'python.exe'),
    path.join(os.homedir(), 'miniconda3', 'python.exe'),
  ].filter(Boolean);
  for (const python of [...new Set(candidates)]) {
    const probe = spawnSync(python, ['-c', 'from PIL import Image'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    if (probe.status !== 0) continue;
    const result = spawnSync(python, ['scripts/prepare_photos.py', source], {
      stdio: 'inherit',
      windowsHide: true,
    });
    if (result.status !== 0)
      throw Error('Photo synchronization failed. Fix the reported error and retry.');
    return;
  }
  throw Error(
    'Photo synchronization needs Python with Pillow. Set PYTHON_BIN to that Python executable, or install Pillow with python -m pip install Pillow.',
  );
}

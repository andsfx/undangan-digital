import { chmod, lstat, mkdir, readdir, readFile, realpath, rm } from 'node:fs/promises';
import path from 'node:path';

async function noSymlinkAncestors(target) {
  let current = path.resolve(target);
  for (;;) {
    try {
      if ((await lstat(current)).isSymbolicLink()) throw new Error('Unsafe symlink in private path');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
}

export async function privateDirectory(directory) {
  const absolute = path.resolve(directory);
  await noSymlinkAncestors(absolute);
  await mkdir(absolute, { recursive: true, mode: 0o700 });
  const stat = await lstat(absolute);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Invalid private directory');
  if (process.platform !== 'win32') {
    if (stat.uid !== process.getuid()) throw new Error('Private directory belongs to another user');
    await chmod(absolute, 0o700);
  }
  return absolute;
}

export async function protectTree(directory) {
  const stat = await lstat(directory);
  if (stat.isSymbolicLink()) throw new Error('Symlink in session state');
  if (process.platform !== 'win32') {
    if (stat.uid !== process.getuid()) throw new Error('State belongs to another user');
    await chmod(directory, stat.isDirectory() ? 0o700 : 0o600);
  }
  if (stat.isDirectory()) {
    for (const entry of await readdir(directory)) await protectTree(path.join(directory, entry));
  }
}

export async function readToken(file) {
  if (!path.isAbsolute(file)) throw new Error('WA_TOKEN_FILE must be absolute');
  await noSymlinkAncestors(file);
  const stat = await lstat(file);
  if (!stat.isFile() || stat.size > 256) throw new Error('Invalid worker token file');
  if (process.platform !== 'win32' && (stat.uid !== process.getuid() || (stat.mode & 0o077))) {
    throw new Error('Worker token must be owned by this user with mode 0600');
  }
  const token = (await readFile(file, 'utf8')).trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || Buffer.from(token, 'base64url').length !== 32
    || Buffer.from(token, 'base64url').toString('base64url') !== token) throw new Error('Invalid worker token');
  return token;
}

export async function removeAuthDirectory(sessionRoot, authDirectory) {
  const root = await realpath(sessionRoot);
  const target = path.resolve(authDirectory);
  if (path.dirname(target) !== root || path.basename(target) !== 'auth') throw new Error('Invalid auth cleanup target');
  await noSymlinkAncestors(target);
  try { await protectTree(target); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await rm(target, { recursive: true, force: true });
  try { await lstat(target); throw new Error('Auth cleanup incomplete'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

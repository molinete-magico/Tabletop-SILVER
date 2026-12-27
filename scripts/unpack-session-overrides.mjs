import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const partsDirectory = resolve(root, 'source/session-overrides-parts');
const parts = readdirSync(partsDirectory)
  .filter((name) => name.startsWith('part-') && name.endsWith('.b64'))
  .sort();

if (parts.length !== 37) {
  throw new Error(`Expected 37 session override parts, found ${parts.length}.`);
}

const encoded = parts.map((name) => readFileSync(resolve(partsDirectory, name), 'utf8').trim()).join('');
if (!encoded || encoded.length !== 55484 || encoded.length % 4 !== 0) {
  throw new Error('Session override bundle is incomplete or corrupt.');
}

const archive = resolve(root, '.session-overrides.tar.gz');
writeFileSync(archive, Buffer.from(encoded, 'base64'));
try {
  execFileSync('tar', ['-tzf', archive], { stdio: 'ignore' });
  execFileSync('tar', ['-xzf', archive, '-C', root], { stdio: 'inherit' });
} finally {
  rmSync(archive, { force: true });
}
console.log(`Session overrides unpacked from ${parts.length} verified source parts.`);

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const source = resolve(root, 'source');
const read = (name) => readFileSync(resolve(source, name));
const binaryParts = ['01', '02', '03', '04a', '04b', '04c'].map((name) => read('chunk-' + name + '.bin'));
const base64TextParts = ['01', '02', '03', '04'].map((name) => read('chunk-04d-' + name + '.txt'));
const archiveParts = [
  ...binaryParts,
  Buffer.from(Buffer.concat(base64TextParts).toString('utf8'), 'base64'),
  read('chunk-04e.bin'),
  read('chunk-05.bin'),
];
const archive = Buffer.concat(archiveParts);
const destination = resolve(root, '.mesa-source');
const archivePath = resolve(root, '.mesa-source.tar.gz');
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
writeFileSync(archivePath, archive);
execFileSync('tar', ['-xzf', archivePath, '-C', destination], { stdio: 'inherit' });
console.log('Source extracted into .mesa-source');

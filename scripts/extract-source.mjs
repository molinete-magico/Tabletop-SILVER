import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const source = resolve(root, 'source');
const names = Array.from({ length: 8 }, (_, index) => `chunk-${String(index + 1).padStart(2, '0')}.bin`);
const archive = Buffer.concat(names.map((name) => readFileSync(resolve(source, name))));
const destination = resolve(root, '.mesa-source');
const archivePath = resolve(root, '.mesa-source.tar.gz');
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
writeFileSync(archivePath, archive);
execFileSync('tar', ['-xzf', archivePath, '-C', destination], { stdio: 'inherit' });
writeFileSync(resolve(destination, 'src/realtime.ts'), readFileSync(resolve(source, 'realtime.ts')));
writeFileSync(resolve(destination, 'tests/realtime-contract.test.mjs'), readFileSync(resolve(source, 'realtime-contract.test.mjs')));
execFileSync('node', [resolve(source, 'realtime-patches.mjs')], { cwd: root, stdio: 'inherit' });
execFileSync('node', [resolve(source, 'ui-patches.mjs')], { cwd: root, stdio: 'inherit' });
console.log(`Source extracted to ${destination}`);

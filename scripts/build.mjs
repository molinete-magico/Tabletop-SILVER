import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const source = resolve(root, '.mesa-source');
execFileSync('node', ['scripts/extract-source.mjs'], { stdio: 'inherit' });
execFileSync('node', ['source/apply-overrides.mjs'], { cwd: root, stdio: 'inherit' });
execFileSync('node', ['source/rendering-patches.mjs'], { stdio: 'inherit' });
execFileSync('node', ['source/mobile-rendering-patches.mjs'], { stdio: 'inherit' });
execFileSync('node', ['source/token-handoff-patches.mjs'], { stdio: 'inherit' });
execFileSync('node', ['source/branding-patches.mjs'], { stdio: 'inherit' });
execFileSync('node', ['source/multi-select-patches.mjs'], { cwd: root, stdio: 'inherit' });
execFileSync(resolve(root, 'node_modules', '.bin', 'tsc'), ['-p', 'tsconfig.json'], { cwd: source, stdio: 'inherit' });
execFileSync(process.execPath, ['--test', 'tests/realtime-contract.test.mjs', 'tests/security-contract.test.mjs'], { cwd: source, stdio: 'inherit' });
execFileSync(process.execPath, ['--test', 'source/multiple-maps-contract.test.mjs'], { cwd: root, stdio: 'inherit' });
execFileSync(process.execPath, ['--test', 'source/mobile-point-light-regression.test.mjs'], { cwd: root, stdio: 'inherit' });
cpSync(resolve(source, 'public'), resolve(source, 'dist'), { recursive: true });
// Publish the exact Edge Function source as a deployment-scoped module so mesa-api can import it.
cpSync(resolve(source, 'supabase/functions/mesa-api'), resolve(source, 'dist/_edge/mesa-api'), { recursive: true });
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync(resolve(source, 'dist'), resolve(root, 'dist'), { recursive: true });

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const source = resolve(root, '.mesa-source');
execFileSync('node', ['scripts/extract-source.mjs'], { stdio: 'inherit' });
execFileSync(resolve(root, 'node_modules', '.bin', 'tsc'), ['-p', 'tsconfig.json'], { cwd: source, stdio: 'inherit' });
cpSync(resolve(source, 'public'), resolve(source, 'dist'), { recursive: true });
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync(resolve(source, 'dist'), resolve(root, 'dist'), { recursive: true });
cpSync(resolve(source, 'src/canvas.ts'), resolve(root, 'dist/__debug_canvas_source.txt'));

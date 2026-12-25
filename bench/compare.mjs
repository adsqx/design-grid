// Gzip size of grid overlays from npm, bundled exactly like Design Grid. Needs network access.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { sizes } from './bundle.mjs';

const others = [
  ['@layout-lib/core', '0.3.0', "import { createOverlay } from '@layout-lib/core'; createOverlay();"],
  ['grid-overlay', '1.3.0', "import GridOverlay from 'grid-overlay'; new GridOverlay();"],
  ['react-grid-overlay', '1.0.3', "import GridOverlay from 'react-grid-overlay'; globalThis.GridOverlay = GridOverlay;"],
  ['grid-debug-overlay', '1.0.7', "import GridOverlay from 'grid-debug-overlay'; new GridOverlay();"],
];
const dir = mkdtempSync(join(tmpdir(), 'grid-compare-'));
try {
  execFileSync('npm', ['install', '--prefix', dir, '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund',
    ...others.map(([name, version]) => name + '@' + version)], { stdio: 'ignore' });
  const own = await sizes('.');
  const rows = { 'Design Grid': { gzip: own.gzip, lazyGzip: own.lazyGzip } };
  for (const [name, version, contents] of others) {
    const { outputFiles } = await build({
      stdin: { contents, resolveDir: dir }, bundle: true, minify: true, format: 'esm', target: 'es2022', write: false,
      external: ['react', 'react-dom'], outdir: 'out', define: { 'process.env.NODE_ENV': '"production"' },
      loader: { '.css': 'text' }, logLevel: 'error',
    });
    rows[name + ' ' + version] = { gzip: outputFiles.reduce((sum, file) => sum + gzipSync(file.contents, { level: 9 }).length, 0), lazyGzip: 0 };
  }
  console.table(rows);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';

const baseline = '54859b9922793e9e05fdeb4fe867b73bee8e9b20';
export const compare = process.argv.includes('--compare');

// Compile both revisions with the same minifier and target. No checkout or network access.
export async function bundle({ before = false, entry = '.', globalName } = {}) {
  const config = {
    bundle: true, minify: true, target: 'es2022', write: false,
    format: globalName ? 'iife' : 'esm', globalName, packages: 'external',
  };
  if (before) {
    config.entryPoints = ['src/index.ts'];
    config.plugins = [{
      name: 'baseline',
      setup(builder) {
        builder.onLoad({filter: /[\\/]src[\\/](index|geometry)\.ts$/}, ({path}) => ({
          contents: execFileSync('git', ['show', baseline + ':src/' + path.split(/[\\/]/).pop()]),
          loader: 'ts',
        }));
      },
    }];
  } else {
    config.entryPoints = ['dist/' + (entry === '.' ? 'index' : entry) + '.js'];
  }
  return (await build(config)).outputFiles[0].contents;
}

/** Bytes as an application with code splitting loads them: `initial` with the entry, `lazy` on first use. */
export async function sizes(entry) {
  const result = await build({
    bundle: true, minify: true, target: 'es2022', write: false, format: 'esm', packages: 'external',
    entryPoints: ['dist/' + (entry === '.' ? 'index' : entry) + '.js'], splitting: true, outdir: 'split', metafile: true,
  });
  const { outputs } = result.metafile, initial = new Set();
  const load = name => {
    if (initial.has(name)) return;
    initial.add(name);
    for (const next of outputs[name].imports) if (next.kind === 'import-statement' && !next.external) load(next.path);
  };
  load(Object.keys(outputs).find(name => outputs[name].entryPoint?.startsWith('dist/')
    && !outputs[name].entryPoint.endsWith('measure.js')));
  const total = { bytes: 0, gzip: 0, lazyBytes: 0, lazyGzip: 0 };
  for (const file of result.outputFiles) {
    const name = Object.keys(outputs).find(name => file.path.endsWith(name));
    const lazy = !initial.has(name);
    total[lazy ? 'lazyBytes' : 'bytes'] += file.contents.length;
    total[lazy ? 'lazyGzip' : 'gzip'] += gzipSync(file.contents, { level: 9 }).length;
  }
  return total;
}

if (import.meta.main) {
  const rows = {};
  if (compare) {
    const bytes = await bundle({ before: true });
    rows['54859b9'] = { bytes: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length, lazyBytes: 0, lazyGzip: 0 };
  }
  for (const entry of ['.', 'react', 'angular', 'solid']) rows[entry] = await sizes(entry);
  console.table(rows);
}

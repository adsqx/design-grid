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

if (import.meta.main) {
  const rows = {};
  for (const entry of [...(compare ? ['54859b9'] : []), '.', 'react', 'angular', 'solid']) {
    const bytes = await bundle({ before: entry === '54859b9', entry });
    rows[entry] = { bytes: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length };
  }
  console.table(rows);
}

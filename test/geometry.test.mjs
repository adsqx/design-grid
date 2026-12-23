import test from 'node:test';
import assert from 'node:assert/strict';
import { fit, tracks } from '../dist/index.js';

test('columns fill the width exactly, with the gap only between them', () => {
  const t = tracks(1200, 12, 20);
  assert.equal(t.length, 12);
  assert.equal(t[0].start, 0);
  assert.ok(Math.abs(t.at(-1).end - 1200) < 1e-9);
  assert.ok(Math.abs(t[1].start - t[0].end - 20) < 1e-9);
  assert.deepEqual(tracks(100, 12, 20), []);
});

test('any split with the same gap lands on the columns', () => {
  const t = tracks(875, 12, 20);
  for (const parts of [2, 3, 4, 6]) for (const box of tracks(875, parts, 20)) {
    const f = fit(box.start, box.end, t);
    assert.ok(f.fits, JSON.stringify(f));
    assert.equal(f.to - f.from + 1, 12 / parts);
  }
});

test('a different gap is reported with its distance', () => {
  const t = tracks(875, 12, 20), second = tracks(875, 4, 13.6)[1];
  const f = fit(second.start, second.end, t);
  assert.equal(f.fits, false);
  assert.equal(f.from, 4);
  assert.ok(Math.abs(f.left) > 1);
});

test('nearest edges preserve first match on ties and arbitrary track order', () => {
  const columns = [{start: 20, end: 30}, {start: 0, end: 10}, {start: 12, end: 18}];
  assert.deepEqual(fit(16, 24, columns, 6), {from: 1, to: 1, left: -4, right: -6, fits: true});
  assert.equal(fit(1, 2, []), undefined);
  for (const n of [0, -1, 3.5, Infinity, NaN]) assert.deepEqual(tracks(200, n, 8), []);
});

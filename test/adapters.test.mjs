import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot } from 'solid-js';
import { mountDesignGrid } from '@adsq/design-grid';
import { useDesignGrid } from '@adsq/design-grid/react';
import { createDesignGrid } from '@adsq/design-grid/solid';
import { injectDesignGrid } from '@adsq/design-grid/angular';

test('core and Angular entry points import without a browser', () => {
  assert.equal(typeof mountDesignGrid, 'function');
  assert.equal(typeof injectDesignGrid, 'function');
});

test('React and Solid do not create an overlay during server rendering', () => {
  function Example() {
    const grid = useDesignGrid();
    assert.equal(grid(), undefined);
    return null;
  }
  assert.equal(renderToString(createElement(Example)), '');
  createRoot(dispose => {
    assert.equal(createDesignGrid()(), undefined);
    dispose();
  });
});

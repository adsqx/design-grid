// Bundle these as real browser applications to exercise the lifecycle of each adapter.
import '@angular/compiler';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createRoot as solidRoot } from 'solid-js';
import { injectDesignGrid } from '@adsq/design-grid/angular';
import { useDesignGrid } from '@adsq/design-grid/react';
import { createDesignGrid } from '@adsq/design-grid/solid';

const opts = { columns: 8, storageKey: 'adapters' };
window.apps = {
  async angular() {
    class Example {
      constructor() { window.getGrid = injectDesignGrid(opts); }
    }
    Component({ selector: 'demo-root', standalone: true, template: '<main>Angular</main>' })(Example);
    const app = await bootstrapApplication(Example, { providers: [provideZonelessChangeDetection()] });
    window.stopApp = () => app.destroy();
  },
  react() {
    function Example({ value }) {
      window.getGrid = useDesignGrid({ ...opts });
      return createElement('main', null, value);
    }
    const root = createRoot(document.querySelector('demo-root'));
    window.updateApp = value => root.render(createElement(StrictMode, null, createElement(Example, { value })));
    window.updateApp('initial');
    window.stopApp = () => root.unmount();
  },
  solid() {
    solidRoot(dispose => {
      window.getGrid = createDesignGrid(opts);
      window.stopApp = dispose;
    });
  },
};

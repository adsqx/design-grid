// Bundle these as real browser applications to exercise the lifecycle of each adapter.
import '@angular/compiler';
import { Component, inject, NgZone, provideZoneChangeDetection, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { createElement, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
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
  async angularZone() {
    await import('zone.js');
    class Example {
      constructor() {
        window.zone = inject(NgZone);
        window.turns = 0;
        window.zone.onMicrotaskEmpty.subscribe(() => window.turns++);
        window.getGrid = injectDesignGrid({ ...opts, onChange: () => { window.inZone = NgZone.isInAngularZone(); } });
      }
    }
    Component({ selector: 'demo-root', standalone: true, template: '<p>Angular</p>' })(Example);
    await bootstrapApplication(Example, { providers: [provideZoneChangeDetection()] });
  },
  reactHydrate() {
    function Example() {
      window.getGrid = useDesignGrid(opts);
      return createElement('p', null, 'server');
    }
    const tree = createElement(StrictMode, null, createElement(Example));
    const element = document.querySelector('demo-root');
    element.innerHTML = renderToString(tree);
    window.serverHosts = document.querySelectorAll('[data-design-grid]').length;
    window.recovered = [];
    const root = hydrateRoot(element, tree, { onRecoverableError: error => window.recovered.push(error.message) });
    window.stopApp = () => root.unmount();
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

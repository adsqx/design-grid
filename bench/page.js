const $ = selector => document.querySelector(selector);
const board = $('#board'), count = $('#count'), run = $('#run'), statusLine = $('#status');
const versions = typeof previous === 'undefined' ? [['Current', current]] : [['54859b9', previous], ['Current', current]];
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
let grid;

function mount(api) {
  grid?.dispose();
  grid = api.mountDesignGrid({ targets: [{ selector: '#board', gap: 12 }], storageKey: 'design-grid-lab' });
  grid.set({ on: true, vertical: false, baseline: false, audit: true, sizes: false, measure: false, columns: 12 });
}

function populate() {
  const cards = [];
  for (let i = 0; i < Number(count.value); i++) {
    const card = document.createElement('article');
    const off = i % 8 === 0;
    card.innerHTML = '<i></i><b>' + String(i + 1).padStart(3, '0') + '</b><small>' + (off ? '+3 px' : 'Aligned') + '</small>';
    if (off) card.className = 'shift';
    cards.push(card);
  }
  board.replaceChildren(...cards);
  $('#results').replaceChildren();
  statusLine.textContent = 'Ready';
}

async function sample(name, api) {
  mount(api);
  for (let i = 0; i < 4; i++) await frame();
  const expected = Number(count.value);
  const check = () => {
    const boxes = grid.audit();
    if (boxes.length !== expected || boxes.some((p, i) => p.fits !== (i % 8 !== 0))) {
      throw new Error('Placement mismatch for ' + name);
    }
  };
  check();
  // Count reads only for this fixture. Remove instrumentation before timed audits.
  const read = Element.prototype.getBoundingClientRect;
  let idleReads = 0;
  try {
    Element.prototype.getBoundingClientRect = function() {
      if (this === board || this.parentNode === board) idleReads++;
      return read.call(this);
    };
    for (let i = 0; i < 24; i++) await frame();
  } finally { Element.prototype.getBoundingClientRect = read; }

  for (let i = 0; i < 5; i++) grid.audit();
  const times = [];
  for (let i = 0; i < 30; i++) {
    const start = performance.now();
    const boxes = grid.audit();
    times.push(performance.now() - start);
    if (boxes.length !== expected) throw new Error('Unexpected number of boxes');
  }
  check();
  times.sort((a, b) => a - b);
  return { name, cards: expected, medianMs: +((times[14] + times[15]) / 2).toFixed(2), p95Ms: +times[28].toFixed(2), idleReads };
}

window.runBenchmark = async function() {
  if (run.disabled) return;
  run.disabled = count.disabled = true;
  statusLine.textContent = 'Measuring…';
  $('#results').replaceChildren();
  try {
    // The historical build delays its first audit until the page is 400 ms old.
    while (performance.now() < 450) await frame();
    const rows = [];
    for (const [name, api] of versions) rows.push(await sample(name, api));
    for (const row of rows) {
      const tr = $('#results').insertRow();
      for (const key of ['name', 'medianMs', 'p95Ms', 'idleReads']) tr.insertCell().textContent = row[key];
    }
    statusLine.textContent = 'Verified ' + count.value + ' placements';
    return rows;
  } catch (error) {
    statusLine.textContent = error.message;
    throw error;
  } finally { run.disabled = count.disabled = false; }
};
count.addEventListener('change', populate);
run.addEventListener('click', window.runBenchmark);
populate();
mount(current);

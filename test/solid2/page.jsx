// An app on Solid 2 that owns the overlay: drawn by its component, hidden and shown, hydrated.
import { Show, createSignal } from 'solid-js';
import { createDesignGrid } from '@adsq/design-grid/solid';

export function App(props) {
  const [on, setOn] = createSignal(true);
  return <>
    <button type="button" onClick={() => setOn(!on())}>{on() ? 'Hide' : 'Show'}</button>
    <Show when={on()}><Cards columns={props.columns}/></Show>
  </>;
}

function Cards(props) {
  const [count, setCount] = createSignal(3);
  const grid = createDesignGrid({ targets: [{ selector: '.cards' }], gap: '12px', columns: props.columns, onChange: state => { globalThis.changes?.push(state.on); } });
  globalThis.getGrid = grid;
  return <>
    <button type="button" onClick={() => { setCount(count() + 1); grid().set({ on: true }); }}>Add</button>
    <section class="cards" style={{ width: '600px', display: 'grid', 'grid-template-columns': 'repeat(3,1fr)', gap: '12px' }}>
      {Array.from({ length: 12 }, (_, i) => <Show when={i < count()}><p>{i}</p></Show>)}
    </section>
  </>;
}

import { defineWidget, h, svgRoot, createPlayer } from 'texweb/client';
import { createForestView } from '../lib/forest-view.js';
import { CASES, run, layout, depthOf, BIG_HW, BIG_H } from './model.js';
import './style.css';

// Splay top-down: i tre alberi L, T′ e R, un passo alla volta.
// Con case= si guarda uno dei passi generici (zig, zig-zig, zig-zag, zig-zag semplificato, riassemblaggio),
// con i sottoalberi come triangoli; altrimenti si esegue lo Splay di key sull'albero tree, e il lettore
// può scegliere un'altra chiave (anche cliccando su un nodo).

const SLOT = 36, LEVEL = 46, LEFT = 26, TOP = 50;
const px = (x) => LEFT + x * SLOT;
const py = (y) => TOP + y * LEVEL;
const tri = (hw, ht) => `M0 0 L${-hw} ${ht} L${hw} ${ht} Z`;

export default defineWidget({
  name: 'splay-topdown',
  params: {
    case: { type: 'enum', values: ['none', ...Object.keys(CASES)], default: 'none' },
    tree: { type: 'list', default: [12, 5, 25, 20, 30, 15, 24, 13, 18, 16] },
    key: { type: 'string', default: '19' },
    interval: { type: 'number', default: 1800, min: 300 },
  },

  mount(el, { case: which, tree, key: key0, interval }) {
    el.classList.add('w-topdown', 'w-forest');
    const generic = which !== 'none';
    // le chiavi sono numeri oppure lettere, come nel .tex: la chiave cercata va confrontata allo stesso modo
    const numeric = tree.every((k) => typeof k === 'number');
    const parseKey = (v) => {
      const t = String(v).trim();
      if (!t) return null;
      if (!numeric) return t;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };
    let key = parseKey(key0) ?? tree[0];
    let frames;

    const svg = svgRoot(400, 260, { 'aria-label': 'Splay top-down: gli alberi L, T′ e R, un passo alla volta' });
    const view = createForestView(svg, { radius: 14, onClick: generic ? null : (id) => id.startsWith('n-') && splay(keyOfId.get(id)) });
    const note = h('p', { class: 'widget-note' });
    const keyOfId = new Map();

    function compute() {
      frames = generic
        ? CASES[which].map((st) => ({ ...st, side: new Map(), hl: null }))
        : run(tree, key);
      // la figura ha sempre la stessa dimensione: quella che basta per tutti i fotogrammi
      let w = 1, d = 0;
      for (const f of frames) {
        const { items, width } = layout(f.parts, { sideOf: (k) => f.side.get(k) });
        w = Math.max(w, width);
        d = Math.max(d, depthOf(items));
      }
      const W = 2 * LEFT + (w - 1) * SLOT, H = TOP + d * LEVEL + 14;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.style.maxWidth = `${Math.round(W * 1.4)}px`;
    }

    function draw(n) {
      const f = frames[n];
      const { items, edges } = layout(f.parts, { sideOf: (k) => f.side.get(k), path: f.path ?? [], rot: f.rot ?? null });
      const specs = [];
      for (const it of items) {
        const x = px(it.x), y = py(it.y), side = it.side ? `c-${it.side}` : '';
        if (it.kind === 'node') {
          keyOfId.set(it.id, it.key);
          specs.push({ id: it.id, x, y, label: it.label, cls: [side, generic && 'td-var', it.key === f.hl && 'fv-hl'].filter(Boolean).join(' ') });
        } else if (it.kind === 'sub') {
          specs.push({ id: it.id, kind: 'shape', x, y, d: tri(0.42 * SLOT, 0.95 * LEVEL), cls: `td-sub ${side}` });
          specs.push({ id: `${it.id}-t`, kind: 'text', x, y: y + 0.64 * LEVEL, text: it.label, cls: 'td-sub-t' });
        } else if (it.kind === 'big') {
          specs.push({ id: it.id, kind: 'shape', x, y, d: tri(BIG_HW * SLOT, BIG_H * LEVEL), cls: `td-big ${side}` });
          specs.push({ id: `${it.id}-t`, kind: 'text', x, y: y + 0.68 * BIG_H * LEVEL, text: it.label, cls: `td-big-t ${side}` });
        } else if (it.kind === 'corner') {
          specs.push({ id: it.id, kind: 'point', x, y });
        } else if (it.kind === 'head') {
          specs.push({ id: it.id, kind: 'text', x, y, text: it.label, cls: `td-head ${side}` });
        } else if (it.kind === 'empty') {
          specs.push({ id: it.id, kind: 'text', x, y, text: it.label, cls: 'td-empty' });
        }
      }
      view.render({ items: specs, edges: edges.map((e) => ({ a: e.a, b: e.b, cls: e.cls ? `e-${e.cls}` : '' })) });
      note.textContent = f.note;
    }

    compute();
    const player = createPlayer({ steps: frames.length, onStep: draw, interval });
    if (generic) {
      el.append(svg, note, player.el);
      return;
    }

    // lo Splay di un'altra chiave riparte dall'albero iniziale
    function splay(k) {
      if (k == null) return;
      key = k;
      input.value = String(k);
      compute();
      player.setSteps(frames.length);
      player.go(0);
      player.play();
    }
    const input = h('input', { type: numeric ? 'number' : 'text', class: 'key-in', value: String(key), 'aria-label': 'chiave' });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') splay(parseKey(input.value)); });
    const controls = h('div', { class: 'controls' }, [
      h('div', { class: 'seg' }, [input, h('button', { type: 'button', class: 'seg-btn sc', onclick: () => splay(parseKey(input.value)) }, 'Splay')]),
      h('div', { class: 'seg' }, h('button', { type: 'button', class: 'seg-btn', title: 'Torna alla chiave di partenza',
        onclick: () => splay(parseKey(key0) ?? tree[0]) }, '↺ Ripristina')),
    ]);
    const hint = h('p', { class: 'widget-note hint' }, 'Si può anche cliccare su un nodo per eseguirne lo Splay, sempre a partire dall\'albero iniziale.');
    el.append(controls, svg, note, player.el, hint);
  },
});

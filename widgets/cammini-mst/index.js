import { defineWidget, h, s as svg, svgRoot } from 'texweb/client';
import { setNote } from '../lib/util.js';
import { graph, sptree, mst } from './model.js';
import './style.css';

// Un minimum spanning tree e l'albero dei cammini minimi da una sorgente, uno accanto all'altro, con le due
// segnature. Il lettore sceglie la sorgente cliccando su un vertice: nel grafo a clessidra i due alberi non
// hanno mai la stessa segnatura, mentre nel triangolo dipende dalla sorgente.

const S = 72, M = 22, R = 14; // pixel per centimetro, margine e raggio dei vertici

export default defineWidget({
  name: 'cammini-mst',
  params: {
    graph: { type: 'enum', values: ['triangolo', 'clessidra'], default: 'clessidra' },
    source: { type: 'string', default: 'a' },
  },

  mount(el, { graph: name0, source }) {
    el.classList.add('w-cmst');
    let name = name0, g = graph(name), s = g.ids.includes(source) ? source : g.ids[0];

    // il grafo con gli archi di un albero in evidenza
    function picture(keys, cls, src) {
      const maxX = Math.max(...g.nodes.map((n) => n.x)), maxY = Math.max(...g.nodes.map((n) => n.y));
      const P = Object.fromEntries(g.nodes.map((n) => [n.id, [n.x * S + M, (maxY - n.y) * S + M]])), on = new Set(keys);
      const root = svgRoot(Math.round(maxX * S + 2 * M), Math.round(maxY * S + 2 * M), { 'aria-label': `Grafo non orientato con ${cls === 'mst' ? 'un minimum spanning tree' : `l'albero dei cammini minimi da ${src}`} in evidenza` });
      const line = (e) => svg('line', { x1: P[e.u][0], y1: P[e.u][1], x2: P[e.v][0], y2: P[e.v][1], class: `cs-e ${on.has(e.key) ? cls : ''}` });
      const text = (e) => svg('text', { x: (P[e.u][0] + P[e.v][0]) / 2, y: (P[e.u][1] + P[e.v][1]) / 2, class: 'cs-w' }, String(e.w));
      const pick = (v) => { s = v; draw(); };
      root.append(...g.edges.map(line), ...g.edges.map(text), ...g.nodes.map((n) => svg('g', {
        class: `cs-v ${n.id === src ? 'is-src' : ''}`, transform: `translate(${P[n.id]})`, onclick: () => pick(n.id),
      }, [svg('circle', { r: R }), svg('text', {}, n.id)])));
      return root;
    }

    const cols = h('div', { class: 'cs-cols' }), sigs = h('div', { class: 'cs-sig' });
    const note = h('p', { class: 'widget-note', 'aria-live': 'polite' });
    const btn = (text, onclick) => h('button', { type: 'button', class: 'seg-btn', onclick }, text);
    const names = { triangolo: 'Tre vertici', clessidra: 'Cinque vertici' };
    const graphBtns = Object.entries(names).map(([k, text]) => [k, btn(text, () => { name = k; g = graph(k); s = g.ids.includes(s) ? s : 'a'; draw(); })]);
    const srcBox = h('div', { class: 'seg cs-src' });

    function draw() {
      const A = mst(g), T = sptree(g, s), same = A.sig.join() === T.sig.join();
      for (const [k, b] of graphBtns) b.classList.toggle('on', k === name);
      srcBox.replaceChildren(...g.ids.map((v) => { const b = btn(v, () => { s = v; draw(); }); b.setAttribute('aria-label', `Sorgente ${v}`); b.classList.toggle('on', v === s); return b; }));
      cols.replaceChildren(
        h('div', { class: 'cs-col' }, [picture(A.keys, 'mst'), h('div', { class: 'cs-cap mst' }, 'Un minimum spanning tree')]),
        h('div', { class: 'cs-col' }, [picture(T.keys, 'spt', s), h('div', { class: 'cs-cap spt' }, ['L\'albero dei cammini minimi da ', h('i', {}, s)])]),
      );
      const row = (label, t, cls, other) => h('tr', { class: cls }, [
        h('th', {}, label), ...t.sig.map((w, i) => h('td', { class: w !== other.sig[i] && 'diff' }, String(w))), h('td', { class: 'tot' }, String(t.w)),
      ]);
      sigs.replaceChildren(h('table', {}, [
        h('tr', {}, [h('th', {}, ''), h('td', { colspan: A.sig.length }, 'segnatura'), h('td', {}, 'peso')]),
        row('minimum spanning tree', A, 'mst', T), row('cammini minimi', T, 'spt', A),
      ]));
      setNote(note, same
        ? `Con sorgente _${s}_ le due segnature sono uguali: anche l'albero dei cammini minimi è un minimum spanning tree.`
        : `Con sorgente _${s}_ l'albero dei cammini minimi pesa ${T.w}, più di un minimum spanning tree, che pesa ${A.w}.`);
    }
    draw();
    el.append(
      h('div', { class: 'controls' }, [
        h('div', { class: 'seg' }, graphBtns.map(([, b]) => b)),
        h('div', { class: 'cs-ctl' }, [h('span', { class: 'ctl-label' }, 'Sorgente'), srcBox]),
      ]),
      cols, sigs, note,
      h('p', { class: 'widget-note hint' }, 'La sorgente si può scegliere anche cliccando su un vertice.'),
    );
  },
});

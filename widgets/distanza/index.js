import katex from 'katex';
import { defineWidget, h, createPlayer } from 'texweb/client';
import { digraph, distances, reachable } from '../lib/digraph.js';
import { setNote } from '../lib/util.js';
import { digraphView, showDist } from '../lib/digraph-view.js';
import './style.css';

// Le distanze da una sorgente scelta dal lettore, e il motivo per cui possono valere -∞. Nella seconda vista
// un cammino da a a e percorre più volte il ciclo b, c, d, che ha peso negativo: ogni volta che arriva in d si
// legge quanto peserebbe il cammino uscendo verso e, ovvero 12 - k se il tratto (b, c, d) è stato percorso k volte.

const LAPS = 4;
const and = (xs) => (xs.length < 2 ? xs.map((x) => `_${x}_`).join('') : `${xs.slice(0, -1).map((x) => `_${x}_`).join(', ')} e _${xs[xs.length - 1]}_`);
const tex = (src, el) => { katex.render(src, el, { throwOnError: false }); return el; };

export default defineWidget({
  name: 'distanza',
  params: {
    source: { type: 'string', default: 'a' },
    interval: { type: 'number', default: 1100, min: 300 },
  },

  mount(el, { source, interval }) {
    el.classList.add('w-distanza');
    const g = digraph('undici');
    let s = g.adj.has(source) ? source : 'a';
    let laps = false; // quale delle due viste si vede

    const view = digraphView(g, { label: 'Grafo orientato pesato con le distanze dalla sorgente', onNode: (v) => { s = v; show(false); } });
    const eq = h('div', { class: 'eq-line' });
    const note = h('p', { class: 'widget-note', 'aria-live': 'polite' });
    const table = h('div', { class: 'ds-table' });

    // ------------------------------------------------- distanze dalla sorgente s
    function drawDistances() {
      const d = distances(g, s), neg = g.ids.filter((v) => d[v] === -Infinity), far = g.ids.filter((v) => d[v] === Infinity);
      // gli archi del ciclo negativo: gli estremi hanno distanza -∞ e dal secondo si torna al primo
      const cycle = g.edges.filter((e) => d[e.u] === -Infinity && reachable(g, [e.v]).has(e.u));
      for (const e of g.edges) view.arc(e.key, cycle.includes(e) && 'is-neg');
      for (const v of g.ids) {
        view.node(v, [v === s && 'is-src', d[v] === Infinity && 'is-dim']);
        view.dist(v, showDist(d[v]), d[v] === -Infinity ? 'neg' : d[v] === Infinity ? 'inf' : '');
      }
      tex(`\\delta(${s}, v) \\text{ per ogni } v \\in V`, eq);
      const parts = [`Accanto a ogni vertice c'è la sua distanza da _${s}_.`];
      if (neg.length) parts.push(`Da _${s}_ si raggiunge il ciclo (_b, c, d, b_), di peso 1\u00a0+\u00a02\u00a0−\u00a04\u00a0=\u00a0−1, quindi ${and(neg)} hanno distanza −∞.`);
      if (far.length) parts.push(far.length === 1 ? `Il vertice _${far[0]}_ non è raggiungibile da _${s}_, e ha distanza +∞.` : `I vertici ${and(far)} non sono raggiungibili da _${s}_, e hanno distanza +∞.`);
      setNote(note, parts.join(' '));
    }

    // ------------------------------------------------- giri sul ciclo negativo
    const walk = ['a', 'b'];
    for (let k = 1; k <= LAPS; k++) walk.push('c', 'd', ...(k < LAPS ? ['b'] : []));
    walk.push('e');
    const cyc = new Set(['b>c', 'c>d', 'd>b']);
    // per ogni passo il peso percorso e il numero k di volte in cui è stato percorso il tratto (b, c, d)
    const steps = walk.map((v, i) => {
      const es = walk.slice(1, i + 1).map((x, j) => g.byKey.get(`${walk[j]}>${x}`));
      return { v, last: es[es.length - 1], w: es.reduce((a, e) => a + e.w, 0), k: walk.slice(0, i + 1).filter((x) => x === 'd').length };
    });

    function drawLap(i) {
      if (!laps) return;
      const { v, last, w, k } = steps[i], end = i === steps.length - 1;
      for (const e of g.edges) view.arc(e.key, cyc.has(e.key) && 'is-neg', e === last);
      for (const x of g.ids) { view.node(x, [x === 'a' && 'is-src', x === v && x !== 'a' && 'is-hl']); view.dist(x, ''); }
      tex(`w(${walk.slice(0, i + 1).join(', ')}) = ${w}`, eq);
      table.replaceChildren(h('table', {}, [
        h('tr', {}, [h('th', {}, tex('k', h('span'))), ...Array.from({ length: LAPS }, (_, j) => h('td', { class: j + 1 === k && 'cur' }, String(j + 1))), h('td', {}, '…')]),
        h('tr', {}, [h('th', {}, tex('12 - k', h('span'))), ...Array.from({ length: LAPS }, (_, j) => h('td', { class: j + 1 === k && 'cur' }, j < k ? String(12 - (j + 1)) : '')), h('td', {}, '')]),
      ]));
      if (i === 0) setNote(note, 'Il cammino parte da _a_, e il suo peso è 0.');
      else if (end) setNote(note, `Il cammino arriva in _e_ con peso ${w}. Con un giro in più peserebbe ${w - 1}, e così via: nessun cammino è minimo, e la distanza di _e_ da _a_ è −∞.`);
      else if (v === 'd') setNote(note, `Il cammino arriva in _d_ con peso ${w}, dopo aver percorso ${k === 1 ? 'una volta' : `${k} volte`} il tratto (_b, c, d_). Uscendo ora verso _e_, il cammino peserebbe ${w} + 3 = ${w + 3}.`);
      else setNote(note, `Con l'arco (_${last.u}_, _${last.v}_), di peso ${String(last.w).replace('-', '−')}, si arriva in _${v}_ con peso ${w}.`);
    }

    const player = createPlayer({ steps: steps.length, onStep: drawLap, interval, autoplay: false });
    const btn = (text, title, onclick) => h('button', { type: 'button', class: 'seg-btn', title, onclick }, text);
    const bDist = btn('Distanze', 'Le distanze dalla sorgente scelta', () => show(false));
    const bLaps = btn('Giri sul ciclo negativo', 'Un cammino da a a e che percorre più volte il ciclo', () => show(true));
    const hint = h('p', { class: 'widget-note hint' }, 'Si clicca su un vertice per usarlo come sorgente.');

    function show(on) {
      laps = on;
      bDist.classList.toggle('on', !on);
      bLaps.classList.toggle('on', on);
      player.el.hidden = table.hidden = !on;
      hint.hidden = on;
      player.pause();
      if (on) { player.go(0); player.play(); } else drawDistances();
    }
    el.append(h('div', { class: 'controls' }, h('div', { class: 'seg' }, [bDist, bLaps])), view.svg, eq, table, note, player.el, hint);
    show(false);
  },
});

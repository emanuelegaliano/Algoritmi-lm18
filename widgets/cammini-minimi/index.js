import katex from 'katex';
import { defineWidget, h, createPlayer } from 'texweb/client';
import { sc, setNote } from '../lib/util.js';
import { digraph, distances, minEdges, visit, pathTo, pathEdges } from '../lib/digraph.js';
import { digraphView, showDist } from '../lib/digraph-view.js';
import './style.css';

// Dal grafo G al grafo dei cammini minimi da s, poi all'albero dei cammini minimi con una visita (BFS o DFS)
// che riempie l'array Pred, e infine al cammino minimo verso un vertice, ricostruito a ritroso con Pred.
// Il lettore sceglie la sorgente e la visita, e clicca su un vertice per ricostruirne il cammino.

const tex = (src, el) => { katex.render(src, el, { throwOnError: false }); return el; };
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);
const num = (v) => String(v).replace('-', '−');

export default defineWidget({
  name: 'cammini-minimi',
  params: {
    source: { type: 'string', default: 'a' },
    visit: { type: 'enum', values: ['dfs', 'bfs'], default: 'dfs' },
    // il vertice di cui si ricostruisce il cammino minimo alla fine
    target: { type: 'string', default: 'g' },
    interval: { type: 'number', default: 2000, min: 300 },
  },

  mount(el, { source, visit: kind0, target: target0, interval }) {
    el.classList.add('w-cammini');
    const g = digraph('otto');
    let s = g.adj.has(source) ? source : 'a', kind = kind0, target = target0;
    let d, E, tree, last; // distanze, archi di G'_s, visita e ultimo fotogramma

    const view = digraphView(g, { label: 'Dal grafo pesato all\'albero dei cammini minimi', scale: 82, onNode: choose });
    const table = h('div', { class: 'cm-table' });
    const eq = h('div', { class: 'eq-line' });
    const note = h('p', { class: 'widget-note', 'aria-live': 'polite' });

    // i fotogrammi: G con le distanze, G'_s, un vertice scoperto alla volta, il cammino verso target
    function compute() {
      d = distances(g, s);
      E = minEdges(g, d);
      tree = visit(g, s, E, kind);
      if (!tree.pred.has(target)) target = tree.order[tree.order.length - 1].v;
      last = tree.order.length + 2;
    }

    function draw(i) {
      const seen = i < 2 ? [] : tree.order.slice(0, i - 1), done = new Set(seen.map((x) => x.v));
      const inE = new Set(E.map((e) => e.key)), inT = new Set(seen.filter((x) => x.e).map((x) => x.e.key));
      const cur = i >= 2 && i < last ? seen[seen.length - 1] : null, final = i === last;
      const path = final ? pathTo(tree.pred, target) : [], onPath = new Set(pathEdges(g, path).map((e) => e.key));
      for (const e of g.edges) {
        const state = i === 0 ? '' : inT.has(e.key) ? 'is-tree' : inE.has(e.key) ? 'is-min' : 'is-out';
        view.arc(e.key, state, onPath.has(e.key));
      }
      for (const v of g.ids) {
        view.node(v, [v === s ? 'is-src' : cur?.v === v && 'is-hl', final && v === target && 'is-target', d[v] === Infinity && 'is-dim']);
        view.dist(v, showDist(d[v]), d[v] === Infinity ? 'inf' : '');
      }
      table.replaceChildren(h('table', {}, [
        h('tr', {}, ['v', `\\delta(${s},v)`, '\\mathit{Pred}(v)'].map((t) => h('th', {}, tex(t, h('span'))))),
        ...g.ids.map((v) => h('tr', { class: [cur?.v === v && 'cur', path.includes(v) && 'path'].filter(Boolean).join(' ') }, [
          h('th', {}, v), h('td', {}, showDist(d[v])),
          h('td', {}, done.has(v) ? (tree.pred.get(v) ?? h('span', { class: 'sc' }, 'nil')) : d[v] === Infinity ? '–' : ''),
        ])),
      ]));

      if (i === 0) {
        tex(`G = (V, E), \\quad s = ${s}`, eq);
        setNote(note, `Il grafo _G_, con le distanze da _${s}_ accanto ai vertici.`);
      } else if (i === 1) {
        katex.render(`E_{${s}}' = \\{(u,v) \\in \\pi : \\pi \\in ${sc('Min\\_Paths')}(G; ${s})\\}`, eq, { throwOnError: false });
        // gli archi esclusi che partono da un vertice raggiungibile; gli altri sono fuori comunque
        const from = g.edges.filter((e) => Number.isFinite(d[e.u])), out = from.filter((e) => !inE.has(e.key));
        const among = from.length < g.edges.length ? 'Tra gli archi che partono da vertici raggiungibili, ' : '';
        setNote(note, E.length === 0 ? `Da _${s}_ non esce nessun arco: l'unico cammino minimo da _${s}_ è (_${s}_).`
          : `Il grafo dei cammini minimi da _${s}_ ha ${E.length} ${E.length === 1 ? 'arco' : 'archi'} su ${g.edges.length}.${out.length ? ` ${among}${among ? (out.length === 1 ? 'resta' : 'restano') : (out.length === 1 ? 'Resta' : 'Restano')} fuori ${and(out.map((e) => `(_${e.u}_, _${e.v}_)`))}: ${and(out.map((e) => `${num(d[e.u])}\u00a0${e.w < 0 ? '−' : '+'}\u00a0${Math.abs(e.w)}\u00a0>\u00a0${num(d[e.v])}`))}.` : ''}`);
      } else if (cur) {
        if (cur.e) tex(`\\mathit{Pred}(${cur.v}) = ${cur.e.u}`, eq); else katex.render(`\\mathit{Pred}(${s}) = ${sc('nil')}`, eq, { throwOnError: false });
        setNote(note, cur.e ? `La visita scopre _${cur.v}_ con l'arco (_${cur.e.u}_, _${cur.e.v}_), che entra nell'albero.`
          : `La visita ${kind === 'bfs' ? 'in ampiezza' : 'in profondità'} del grafo dei cammini minimi parte dalla sorgente _${s}_.`);
      } else {
        const back = [...path].reverse(), w = pathEdges(g, path).map((e) => e.w);
        katex.render(`${back.join(' \\to ')} \\to ${sc('nil')}`, eq, { throwOnError: false });
        setNote(note, path.length === 1 ? `La sorgente _${s}_ non ha predecessore: il cammino minimo è (_${s}_), di peso 0.`
          : `Seguendo _Pred_ da _${target}_ si torna alla sorgente _${s}_. Letto al contrario, il cammino minimo è (_${path.join(', ')}_), di peso ${w.length > 1 ? `${w.map((x, j) => (!j ? num(x) : `${x < 0 ? '−' : '+'}\u00a0${Math.abs(x)}`)).join('\u00a0')}\u00a0=\u00a0` : ''}${num(d[target])}.`);
      }
    }

    compute();
    const player = createPlayer({ steps: last + 1, onStep: draw, interval, loopPause: 3500 });
    const btn = (text, title, onclick) => h('button', { type: 'button', class: 'seg-btn', title, 'aria-label': title, onclick }, text);
    const srcBtns = new Map(g.ids.map((v) => [v, btn(v, `Sorgente ${v}`, () => { s = v; restart(); })]));
    const visitBtns = new Map([['dfs', btn('DFS', 'Visita in profondità', () => { kind = 'dfs'; restart(); })], ['bfs', btn('BFS', 'Visita in ampiezza', () => { kind = 'bfs'; restart(); })]]);
    const sync = () => {
      for (const [v, b] of srcBtns) b.classList.toggle('on', v === s);
      for (const [k, b] of visitBtns) b.classList.toggle('on', k === kind);
    };
    function restart() {
      compute(); sync();
      player.pause(); player.setSteps(last + 1); player.play();
    }
    // il cammino verso un vertice si vede nell'ultimo fotogramma, quando l'albero è completo
    function choose(v) {
      player.pause();
      if (!tree.pred.has(v)) { setNote(note, `Il vertice _${v}_ non è raggiungibile da _${s}_: non ha un cammino minimo né un predecessore.`); return; }
      target = v;
      player.go(last);
    }
    sync();
    el.append(
      h('div', { class: 'controls' }, [
        h('div', {}, [h('span', { class: 'ctl-label' }, 'Sorgente'), h('div', { class: 'seg cm-src' }, [...srcBtns.values()])]),
        h('div', {}, [h('span', { class: 'ctl-label' }, 'Visita'), h('div', { class: 'seg' }, [...visitBtns.values()])]),
      ]),
      h('div', { class: 'cm-cols' }, [view.svg, table]), eq, note, player.el,
      h('p', { class: 'widget-note hint' }, 'Si clicca su un vertice per ricostruire il suo cammino minimo.'),
    );
  },
});

import katex from 'katex';
import { defineWidget, h, s, svgRoot, createPlayer } from 'texweb/client';
import { sc } from '../lib/util.js';
import { graph, runColoring, runBoruvka, runKruskal, runPrim, parseStep, cycleFromKeys } from './model.js';
import './style.css';

// Un grafo pesato non orientato i cui archi si colorano un passo alla volta: di blu quelli che entrano
// nel minimum spanning tree, di rosso (tratteggiati) quelli che restano fuori. Il parametro algo sceglie
// chi decide i passi: il processo di colorazione generico (con i passi dati, e quelli che il lettore
// aggiunge scegliendo un taglio o un ciclo), oppure gli algoritmi di Borůvka, Kruskal e Prim.

const MACROS = { '\\ExtractMin': sc('Extract-Min'), '\\DecreaseKey': sc('Decrease-Key') };
const tex = (src, el) => katex.render(src, el, { throwOnError: false, macros: { ...MACROS } });

// i nomi delle operazioni nelle spiegazioni vanno in maiuscoletto, come nel PDF
const OPS = /(Extract-Min|Decrease-Key)/;
const richText = (el, text) => el.replaceChildren(...text.split(OPS).filter(Boolean)
  .map((part) => (OPS.test(part) ? h('span', { class: 'sc' }, part) : part)));

const S = 70; // pixel per centimetro
const M = 22; // margine attorno al grafo
const R = 13; // raggio dei vertici

export default defineWidget({
  name: 'mst',
  params: {
    algo: { type: 'enum', values: ['colorazione', 'boruvka', 'kruskal', 'prim'], default: 'colorazione' },
    graph: { type: 'enum', values: ['quattro', 'sette'], default: 'quattro' },
    // i passi del processo di colorazione, ad esempio {rosso d b c, blu a}
    steps: { type: 'list', default: [] },
    // il vertice da cui parte l'algoritmo di Prim
    start: { type: 'string', default: 'a' },
    // se il lettore può aggiungere passi blu e rossi (solo per il processo di colorazione)
    actions: { type: 'boolean', default: true },
    interval: { type: 'number', default: 2300, min: 300 },
  },

  mount(el, { algo, graph: gname, steps: steps0, start, actions, interval }) {
    el.classList.add('w-mst');
    const g = graph(gname);
    const interactive = algo === 'colorazione' && actions;
    const initialSteps = steps0.map(String).filter(parseStep);
    let steps = initialSteps;
    const selV = new Set(), selE = new Set(); // il lato del taglio e gli archi del ciclo scelti dal lettore

    // le coordinate in pixel, con l'asse y verso il basso
    const xs = g.nodes.map((n) => n.x), ys = g.nodes.map((n) => n.y);
    const minX = Math.min(...xs), maxY = Math.max(...ys);
    const W = (Math.max(...xs) - minX) * S + 2 * M, Hh = (maxY - Math.min(...ys)) * S + 2 * M;
    const P = Object.fromEntries(g.nodes.map((n) => [n.id, { x: (n.x - minX) * S + M, y: (maxY - n.y) * S + M }]));

    const svg = svgRoot(Math.round(W), Math.round(Hh), { 'aria-label': 'Grafo pesato: gli archi si colorano di blu o di rosso, un passo alla volta' });
    const layers = ['halo', 'edge', 'mark', 'weight', 'node'].map((name) => s('g', { class: `mst-${name}s` }));
    const [gHalo, gEdge, gMark, gWeight, gNode] = layers;
    svg.append(...layers);

    const E = new Map(); // chiave -> { halo, line }
    for (const e of g.edges) {
      const a = P[e.u], b = P[e.v], at = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      const halo = s('line', { ...at, class: 'mst-halo' });
      const line = s('line', { ...at, class: 'mst-e' });
      gHalo.append(halo);
      gEdge.append(line);
      if (interactive) {
        gEdge.append(s('line', { ...at, class: 'mst-hit', onclick: () => { toggle(selE, e.key); draw(player.index); } },
          s('title', {}, `Arco ${e.name}`)));
      }
      gWeight.append(s('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, class: 'mst-w' }, String(e.w)));
      E.set(e.key, { halo, line, e });
    }
    const V = new Map(); // vertice -> gruppo
    for (const n of g.nodes) {
      const p = P[n.id];
      const node = s('g', {
        class: interactive ? 'mst-v mst-click' : 'mst-v', transform: `translate(${p.x},${p.y})`,
        onclick: interactive ? () => { toggle(selV, n.id); draw(player.index); } : null,
      }, [s('circle', { r: R }), s('text', {}, n.id)]);
      gNode.append(node);
      V.set(n.id, node);
    }

    const eq = h('div', { class: 'eq-line', 'aria-live': 'polite' });
    const note = h('p', { class: 'widget-note' });
    const order = algo === 'kruskal' && h('div', { class: 'mst-order', 'aria-label': 'Gli archi in ordine di peso' });
    const table = algo === 'prim' && h('div', { class: 'mst-prim' });

    let frames = [], opStart = [];
    function compute() {
      if (algo === 'boruvka') ({ frames } = runBoruvka(g));
      else if (algo === 'kruskal') ({ frames } = runKruskal(g));
      else if (algo === 'prim') ({ frames } = runPrim(g, start));
      else ({ frames, opStart } = runColoring(g, steps));
    }

    // un pallino sull'arco, vicino al vertice at: l'albero blu di at ha selezionato quell'arco
    function mark(key, at) {
      const { e } = E.get(key), a = P[at], b = P[at === e.u ? e.v : e.u];
      const len = Math.hypot(b.x - a.x, b.y - a.y), t = (R + 9) / len;
      return s('circle', { cx: a.x + (b.x - a.x) * t, cy: a.y + (b.y - a.y) * t, r: 4.2, class: 'mst-dot' });
    }

    function draw(i) {
      const f = frames[i];
      const picking = selV.size > 0 || selE.size > 0; // mentre il lettore sceglie, si vede solo la sua scelta
      const focus = new Set(picking ? selE : f.focus), chosen = new Set(f.chosen);
      const cut = new Set(picking ? selV : f.cut ?? []), hl = new Set(f.hlv);
      for (const [key, { halo, line }] of E) {
        const c = f.colors[key];
        line.setAttribute('class', ['mst-e', c && `is-${c}`, chosen.has(key) && 'is-chosen'].filter(Boolean).join(' '));
        halo.setAttribute('class', focus.has(key) ? (picking ? 'mst-halo on pick' : 'mst-halo on') : 'mst-halo');
      }
      for (const [id, node] of V) {
        node.classList.toggle('in-cut', cut.has(id));
        node.classList.toggle('pick', picking && selV.has(id));
        node.classList.toggle('is-hl', hl.has(id));
      }
      gMark.replaceChildren(...f.marks.map((m) => mark(m.key, m.at)));

      eq.replaceChildren();
      if (f.eq) { const span = h('span'); tex(f.eq, span); eq.append(span); }
      richText(note, f.note);
      if (order) drawOrder(f);
      if (table) drawTable(f);
    }

    // Kruskal: la lista degli archi in ordine di peso, con il colore di quelli già esaminati
    function drawOrder(f) {
      const { order: keys, cur } = f.kruskal;
      order.replaceChildren(...keys.map((key, j) => {
        const { e } = E.get(key), c = f.colors[key];
        return h('span', { class: ['mst-chip', c && `is-${c}`, j === cur && 'cur'].filter(Boolean).join(' ') },
          [h('span', { class: 'nm' }, e.name), h('span', { class: 'wt' }, String(e.w))]);
      }));
    }

    // Prim: per ogni vertice la storia della chiave e di pred, e la posizione nell'ordine di estrazione
    function drawTable(f) {
      const { rows, changed } = f.prim, ch = new Set(changed), hl = new Set(f.hlv);
      const hist = (vals, show) => vals.flatMap((v, j) => {
        const txt = show(v);
        return j < vals.length - 1 ? [h('s', {}, txt), ' '] : [h('span', {}, txt)];
      });
      const k = (v) => (v === Infinity || v === null ? '+∞' : String(v));
      const p = (v) => (v ?? 'NIL');
      table.replaceChildren(h('table', {}, [
        h('tr', {}, [h('th', {}, 'v'), h('th', {}, 'k[v]'), h('th', {}, 'pred[v]'), h('th', {}, 'estratto')]),
        ...rows.map((r) => h('tr', { class: [ch.has(r.v) && 'changed', hl.has(r.v) && !ch.has(r.v) && 'cur', !r.inQ && 'out'].filter(Boolean).join(' ') }, [
          h('th', {}, r.v), h('td', {}, hist(r.keys, k)), h('td', {}, hist(r.preds, p)), h('td', {}, r.pos ? String(r.pos) : ''),
        ])),
      ]));
    }

    compute();
    const player = createPlayer({ steps: frames.length, onStep: (i) => draw(i), interval, autoplay: frames.length > 1 });

    const toggle = (set, x) => (set.has(x) ? set.delete(x) : set.add(x));
    const hint = interactive && h('p', { class: 'widget-note hint' });
    const HINT = 'Si clicca sui vertici per scegliere un lato del taglio, poi su Passo blu. Si clicca sugli archi di un ciclo, poi su Passo rosso. Il nuovo passo parte dal fotogramma visualizzato.';

    // un nuovo passo parte dal fotogramma visualizzato: i passi già applicati restano, quelli successivi
    // si scartano, e il nuovo passo si guarda subito
    function act(raw) {
      const done = opStart.filter((f) => f < player.index).length;
      steps = [...steps.slice(0, done), raw];
      selV.clear(); selE.clear();
      hint.textContent = HINT;
      compute();
      player.setSteps(frames.length, { keep: true });
      const begin = opStart[opStart.length - 1];
      player.go(begin);
      if (begin < frames.length - 1) player.play(); else player.pause();
    }
    function warn(text) { hint.textContent = text; }

    const btn = (label, title, onclick, cls = 'seg-btn') => h('button', { type: 'button', class: cls, title, onclick }, label);
    const controls = interactive && h('div', { class: 'controls' }, [
      h('div', { class: 'seg' }, [
        btn('Passo blu', 'Colora di blu l\'arco più leggero tra quelli non colorati che attraversano il taglio', () => {
          if (!selV.size) return warn('Per il passo blu si sceglie prima un lato del taglio, cliccando sui suoi vertici.');
          act(`blu ${[...selV].sort().join(' ')}`);
        }, 'seg-btn mst-btn-blu'),
        btn('Passo rosso', 'Colora di rosso l\'arco più pesante tra quelli non colorati del ciclo', () => {
          if (!selE.size) return warn('Per il passo rosso si scelgono prima gli archi di un ciclo, cliccando su ciascuno.');
          const c = cycleFromKeys(g, [...selE]);
          if (!c.ok) return warn(`Non è un passo rosso: ${c.reason}.`);
          act(`rosso ${c.vs.join(' ')}`);
        }, 'seg-btn mst-btn-rosso'),
      ]),
      h('div', { class: 'seg' }, btn('↺ Ripristina', 'Torna ai passi di partenza', () => {
        steps = initialSteps; selV.clear(); selE.clear(); hint.textContent = HINT;
        compute(); player.pause(); player.setSteps(frames.length);
      })),
    ]);
    if (hint) hint.textContent = HINT;
    el.append(...[controls, svg, eq, note, order, table, player.el, hint].filter(Boolean));
  },
});

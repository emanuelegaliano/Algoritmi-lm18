import katex from 'katex';
import { defineWidget, h, s, svgRoot, createPlayer } from 'texweb/client';
import { outline } from '../clustering/model.js';
import { graph, thresholds, kruskalTree, otherTrees, signature, countUpTo } from './model.js';
import './style.css';

// La segnatura dello spanning tree di Kruskal, ricostruita una soglia alla volta: a ogni soglia λ si vedono
// gli archi di peso al più λ, le componenti connesse di G_λ e i pesi trovati finora. Il lettore può
// confrontare T_K con un altro spanning tree S: S non ha mai più archi di T_K entro la soglia, e la sua
// segnatura non è mai più piccola, componente per componente.

const S = 92; // pixel per centimetro
const M = 46; // margine attorno al grafo
const R = 17; // raggio dei vertici
const PAD = 30; // distanza tra i vertici e il contorno della loro componente

const setName = (C) => `{${C.join(', ')}}`;
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

export default defineWidget({
  name: 'segnatura',
  params: {
    interval: { type: 'number', default: 2600, min: 300 },
  },

  mount(el, { interval }) {
    el.classList.add('w-segnatura');
    const g = graph('sei'), rows = thresholds(g), n = g.ids.length;
    const tk = signature(g, kruskalTree(g)), others = otherTrees(g);
    let other = -1; // l'indice dello spanning tree S da confrontare, oppure -1

    const maxX = Math.max(...g.nodes.map((v) => v.x)), maxY = Math.max(...g.nodes.map((v) => v.y));
    const P = Object.fromEntries(g.nodes.map((v) => [v.id, { x: v.x * S + M, y: (maxY - v.y) * S + M }]));
    const svg = svgRoot(Math.round(maxX * S + 2 * M), Math.round(maxY * S + 2 * M), { 'aria-label': 'Grafo pesato: gli archi entro la soglia e le componenti connesse che formano' });
    const [gHull, gHalo, gEdge, gWeight, gNode] = ['hulls', 'halos', 'edges', 'weights', 'nodes'].map((c) => s('g', { class: `sg-${c}` }));
    svg.append(gHull, gHalo, gEdge, gWeight, gNode);
    const E = new Map();
    for (const e of g.edges) {
      const a = P[e.u], b = P[e.v], pos = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      const halo = s('line', { ...pos, class: 'sg-halo' }), line = s('line', { ...pos, class: 'sg-e' });
      const text = s('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, class: 'sg-w' }, String(e.w));
      gHalo.append(halo); gEdge.append(line); gWeight.append(text);
      E.set(e.key, { e, halo, line, text });
    }
    for (const v of g.nodes) {
      gNode.append(s('g', { class: 'sg-v', transform: `translate(${P[v.id].x},${P[v.id].y})` }, [s('circle', { r: R }), s('text', {}, v.id)]));
    }

    // il contorno di una componente; il modello ha l'asse y verso l'alto, qui è verso il basso
    function hull(C) {
      const o = outline(C.map((v) => ({ x: P[v].x, y: -P[v].y })), PAD);
      if (o.circle) return s('circle', { cx: o.circle.x, cy: -o.circle.y, r: PAD, class: 'sg-hull' });
      const at = (a, t) => `${(a.x + PAD * Math.cos((t * Math.PI) / 180)).toFixed(1)},${(-(a.y + PAD * Math.sin((t * Math.PI) / 180))).toFixed(1)}`;
      const d = o.arcs.map((a, j) => `${j ? 'L' : 'M'}${at(a, a.a0)} A${PAD},${PAD} 0 ${a.a1 - a.a0 > 180 ? 1 : 0} 0 ${at(a, a.a1)}`).join(' ');
      return s('path', { d: `${d} Z`, class: 'sg-hull' });
    }

    const tex = (src, node) => { katex.render(src, node, { throwOnError: false }); return node; };
    const sig = h('div', { class: 'sg-sig' });
    const table = h('div', { class: 'sg-table' });
    const note = h('p', { class: 'widget-note', 'aria-live': 'polite' });

    // le due segnature, una sopra l'altra: i pesi oltre la soglia sono ancora da trovare (per T_K) o attenuati
    function drawSig(lambda) {
      const T = other >= 0 ? others[other] : null, found = countUpTo(tk, lambda);
      const line = (label, cells) => h('tr', {}, [h('th', {}, tex(label, h('span'))), ...cells]);
      sig.replaceChildren(h('table', {}, [
        line('\\sigma(T_K)', tk.map((w, i) => h('td', { class: i < found ? 'on' : 'off' }, i < found ? String(w) : '·'))),
        ...(T ? [
          h('tr', { class: 'cmp', 'aria-hidden': 'true' }, [h('th', {}, ''), ...T.sig.map((w, i) => h('td', {}, i < found ? h('span', {}, tk[i] < w ? '<' : '=') : ''))]),
          line('\\sigma(S)', T.sig.map((w) => h('td', { class: w <= lambda ? 'on other' : 'other later' }, String(w)))),
        ] : []),
      ]));
    }

    function drawTable(i) {
      const T = other >= 0 ? others[other] : null;
      const head = ['\\lambda', 'c(\\lambda)', '\\text{decremento}', ...(T ? ['T_K \\le \\lambda', 'S \\le \\lambda'] : [])];
      table.replaceChildren(h('table', {}, [
        h('tr', {}, head.map((t) => h('th', {}, tex(t, h('span'))))),
        ...rows.map((r, j) => {
          const lambda = r.lambda ?? -Infinity;
          const cells = [r.lambda ?? 'iniziale', r.c, r.drop ?? '–', ...(T ? [countUpTo(tk, lambda), countUpTo(T.sig, lambda)] : [])];
          return h('tr', { class: [j === i && 'cur', j > i && 'todo', r.drop > 0 && 'hit'].filter(Boolean).join(' ') },
            cells.map((c, k) => h('td', {}, j > i && k > 0 ? '' : h('span', {}, String(c)))));
        }),
      ]));
    }

    function draw(i) {
      const r = rows[i], lambda = r.lambda ?? -Infinity, T = other >= 0 ? others[other] : null;
      const inS = new Set(T ? T.keys : []);
      gHull.replaceChildren(...r.comps.map(hull));
      for (const [key, { e, halo, line, text }] of E) {
        const c = r.colors[key];
        line.setAttribute('class', ['sg-e', c ? `is-${c}` : 'is-out', e.w === lambda && 'cur'].filter(Boolean).join(' '));
        text.setAttribute('class', c ? 'sg-w' : 'sg-w is-out');
        halo.setAttribute('class', ['sg-halo', inS.has(key) && 'in-s', inS.has(key) && e.w > lambda && 'later'].filter(Boolean).join(' '));
      }
      drawSig(lambda);
      drawTable(i);

      let txt;
      if (r.lambda === null) txt = `All'inizio nessun arco è entro la soglia: ogni vertice è una componente connessa a sé, e ce ne sono ${n}.`;
      else {
        const es = g.edges.filter((e) => e.w === r.lambda).map((e) => `(${e.u},${e.v})`), prev = rows[i - 1].c;
        txt = r.drop
          ? `Soglia ${r.lambda}: entra ${and(es)}, che unisce due componenti. Il loro numero passa da ${prev} a ${r.c}, quindi il peso ${r.lambda} compare nella segnatura.`
          : `Soglia ${r.lambda}: entra ${and(es)}, ma i suoi estremi stanno già nella componente ${setName(r.comps.find((C) => C.includes(g.edges.find((e) => e.w === r.lambda).u)))}. Il numero di componenti resta ${r.c}, e il peso ${r.lambda} non compare nella segnatura.`;
      }
      if (T && r.lambda !== null) {
        const a = countUpTo(tk, lambda), b = countUpTo(T.sig, lambda);
        txt += ` Entro la soglia l'albero di Kruskal ha ${a} ${a === 1 ? 'arco' : 'archi'} e S ne ha ${b}.`;
      }
      note.textContent = txt;
    }

    const player = createPlayer({ steps: rows.length, onStep: draw, interval });
    const label = h('span', { class: 'sg-count', 'aria-live': 'polite' });
    const btn = (text, title, onclick) => h('button', { type: 'button', class: 'seg-btn', title, onclick }, text);
    // il confronto si guarda alla soglia corrente: cambiare S non sposta il lettore da un'altra parte
    function choose(j) {
      other = j;
      const on = j >= 0;
      label.textContent = on ? `S: ${j + 1} di ${others.length}` : '';
      hide.hidden = prev.hidden = !on;
      next.textContent = on ? '›' : 'Confronta con un altro spanning tree S';
      next.title = on ? 'Spanning tree successivo' : 'Mostra un altro spanning tree del grafo';
      hint.hidden = !on;
      draw(player.index);
    }
    const prev = btn('‹', 'Spanning tree precedente', () => choose((other + others.length - 1) % others.length));
    const next = btn('', '', () => choose((other + 1) % others.length));
    const hide = btn('Nascondi S', 'Torna a vedere soltanto T_K', () => choose(-1));
    const hint = h('p', { class: 'widget-note hint' }, 'Gli archi di S sono evidenziati in viola. Nelle ultime due colonne, il numero di archi di ciascun albero entro la soglia: quello di S non supera mai quello dell\'albero di Kruskal.');
    el.append(
      h('div', { class: 'controls' }, [h('div', { class: 'seg' }, [prev, next]), label, h('div', { class: 'seg' }, hide)]),
      h('div', { class: 'sg-cols' }, [svg, table]), sig, note, player.el, hint,
    );
    choose(-1);
  },
});

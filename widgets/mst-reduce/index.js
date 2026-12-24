import { defineWidget, h, s, svgRoot, createPlayer } from 'texweb/client';
import { NODES, EDGES, VERTICES, run } from './model.js';
import './style.css';

// Mst-Reduce un'operazione alla volta: i record degli archi con il campo selected, le liste della foresta
// (V,F), l'array comp e il grafo contratto, sul grafo d'esempio con quattro vertici.

const S = 74, M = 24, R = 14;
const sub = (name, i) => [name, h('sub', {}, String(i))];
// nelle spiegazioni i pedici si scrivono L_F ed e1
const rich = (el, text) => el.replaceChildren(...text.split(/(L_F|Adj_F|\be\d\b)/).filter(Boolean).map((p) => {
  const m = /^(L|Adj)_F$/.exec(p) ?? /^(e)(\d)$/.exec(p);
  return m ? h('i', {}, sub(m[1], m[2] ?? 'F')) : p;
}));

export default defineWidget({
  name: 'mst-reduce',
  params: { interval: { type: 'number', default: 3000, min: 300 } },

  mount(el, { interval }) {
    el.classList.add('w-mst-reduce');
    const { frames } = run();
    const P = (u) => ({ x: NODES[u][0] * S + M, y: (1.7 - NODES[u][1]) * S + M });
    const vertex = (p, label, r = R) => s('g', { class: 'mr-v', transform: `translate(${p.x},${p.y})` }, [s('circle', { r }), s('text', {}, String(label))]);
    const tag = (x, y, e) => s('g', { transform: `translate(${x},${y})` }, [
      s('rect', { x: -18, y: -9, width: 36, height: 18, class: 'mr-bg' }),
      s('text', { class: 'mr-w' }, [s('tspan', { class: 'nm' }, 'e'), s('tspan', { class: 'ix', dy: 3 }, String(e.id)), s('tspan', { dy: -3 }, `: ${e.w}`)]),
    ]);

    // il grafo G
    const W = 2.6 * S + 2 * M, H = 1.7 * S + 2 * M;
    const svg = svgRoot(Math.round(W), Math.round(H), { 'aria-label': 'Il grafo G e la foresta (V,F)' });
    const E = new Map(), V = new Map();
    for (const e of EDGES) {
      const a = P(e.u), b = P(e.v), line = s('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'mr-e' });
      svg.append(line);
      E.set(e.id, line);
    }
    for (const e of EDGES) { const a = P(e.u), b = P(e.v); svg.append(tag((a.x + b.x) / 2, (a.y + b.y) / 2, e)); }
    for (const u of VERTICES) { const node = vertex(P(u), u); svg.append(node); V.set(u, node); }

    // il grafo contratto, che si riempie durante la scansione di L_E
    const svg2 = svgRoot(Math.round(W), Math.round(H), { 'aria-label': 'Il grafo contratto' });
    const Y = H / 2, A = { x: M + 4, y: Y }, B = { x: W - M - 4, y: Y };

    const box = (title, body) => h('div', { class: 'mr-box' }, [h('div', { class: 'mr-title' }, title), body]);
    const records = h('div'), lists = h('div'), comp = h('div');
    const note = h('p', { class: 'widget-note', 'aria-live': 'polite' });

    function draw(i) {
      const f = frames[i], prev = frames[i - 1];
      for (const [id, line] of E) line.setAttribute('class', ['mr-e', f.selected.has(id) && 'is-blu', id === f.cur && 'cur'].filter(Boolean).join(' '));
      for (const [u, node] of V) node.setAttribute('class', ['mr-v', u === f.vertex && 'cur', f.comp && `c${f.comp[u]}`].filter(Boolean).join(' '));

      const outcome = (e) => (f.kept.includes(e.id) ? 'copiato' : f.dropped.includes(e.id) ? 'eliminato' : '');
      records.replaceChildren(h('table', {}, [
        h('tr', {}, ['ID', 'estremi', 'peso', 'selected', 'in G′'].map((t) => h('th', {}, t))),
        ...EDGES.map((e) => h('tr', { class: e.id === f.cur ? 'cur' : '' }, [
          h('td', {}, h('i', {}, sub('e', e.id))), h('td', {}, `(${e.u},${e.v})`), h('td', {}, String(e.w)),
          h('td', { class: f.selected.has(e.id) ? 'yes' : 'no' }, f.selected.has(e.id) ? 'TRUE' : 'FALSE'), h('td', { class: 'out' }, outcome(e)),
        ])),
      ]));

      const row = (name, ids, old) => h('tr', {}, [h('th', {}, name), h('td', {}, ids.length
        ? ids.flatMap((id, j) => [j ? h('span', { class: 'arrow' }, '→') : null, h('span', { class: old && ids.length > old.length && j === 0 ? 'mr-cell new' : 'mr-cell' }, ['↗ ', h('i', {}, sub('e', id))])]).filter(Boolean)
        : h('span', { class: 'mr-cell nil' }, 'NIL'))]);
      lists.replaceChildren(h('table', {}, [
        row(h('i', {}, sub('L', 'F')), f.LF, prev?.LF),
        ...VERTICES.map((u) => row([h('i', {}, sub('Adj', 'F')), `[${u}]`], f.adjF[u], prev?.adjF[u])),
      ]));

      comp.replaceChildren(h('table', {}, [
        h('tr', {}, VERTICES.map((u) => h('th', {}, String(u)))),
        h('tr', {}, VERTICES.map((u) => h('td', { class: f.comp ? `c${f.comp[u]}` : '' }, f.comp ? String(f.comp[u]) : '·'))),
      ]));

      const ks = f.kept.map((id) => EDGES[id - 1]);
      svg2.replaceChildren();
      if (f.comp) {
        // ogni arco copiato ha un posto fisso, così non si sposta quando ne arrivano altri
        const slot = { 2: -44, 4: 0, 5: 44 };
        for (const e of ks) svg2.append(s('path', { d: `M${A.x},${A.y} Q${W / 2},${Y + 2 * slot[e.id]} ${B.x},${B.y}`, class: e.id === f.cur ? 'mr-e cur' : 'mr-e' }));
        for (const e of ks) svg2.append(tag(W / 2, Y + slot[e.id], e));
        const nodes = [vertex(A, 1, 18), vertex(B, 2, 18)];
        nodes.forEach((n, j) => n.setAttribute('class', `mr-v c${j + 1}`));
        svg2.append(...nodes);
      } else svg2.append(s('text', { x: W / 2, y: Y, class: 'mr-empty' }, 'non ancora costruito'));
      rich(note, f.note);
    }

    const player = createPlayer({ steps: frames.length, onStep: draw, interval });
    el.append(
      h('div', { class: 'mr-grid' }, [
        box(['Grafo ', h('i', {}, 'G'), ', con ', h('i', {}, 'F'), ' in blu'], svg), box(['Record nella lista ', h('i', {}, sub('L', 'E'))], records),
        box(['Foresta (', h('i', {}, 'V,F'), ')'], lists), box(['Array ', h('i', {}, 'comp'), ' e grafo contratto ', h('i', {}, 'G′')], h('div', {}, [comp, svg2])),
      ]), note, player.el,
    );
    comp.className = 'mr-comp'; records.className = 'mr-records'; lists.className = 'mr-lists';
  },
});

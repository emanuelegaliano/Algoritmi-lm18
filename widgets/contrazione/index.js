import { defineWidget, h, s, svgRoot, createPlayer, getSpeed, prefersReducedMotion } from 'texweb/client';
import { graph, frames as makeFrames, offsets } from './model.js';
import './style.css';

// L'algoritmo di Prim con pre-elaborazione: a ogni riduzione i vertici scelgono il loro arco minimo, e le
// componenti che si formano si contraggono in un solo vertice. Il lettore sceglie il numero k di riduzioni, e
// vede quanti vertici restano all'algoritmo di Prim. Alla fine gli archi trovati tornano nel grafo iniziale.

const S = 78; // pixel per centimetro
const M = 34; // margine attorno al grafo
const R = 13; // raggio dei vertici del grafo iniziale
const RC = 17; // raggio dei vertici contratti
const PAD = 21; // distanza tra gli archi della foresta e il contorno della loro componente

export default defineWidget({
  name: 'contrazione',
  params: {
    graph: { type: 'enum', values: ['sette', 'sedici'], default: 'sette' },
    // il numero di riduzioni all'inizio
    k: { type: 'number', default: 1, min: 0, max: 5 },
    interval: { type: 'number', default: 2600, min: 300 },
  },

  mount(el, { graph: gname, k: k0, interval }) {
    el.classList.add('w-contrazione');
    const g = graph(gname);
    // tutti i livelli possibili, fino a un solo vertice: quelli con k più piccolo ne sono l'inizio
    const all = makeFrames(g, 99).levels.map((l) => l.H), kmax = all.length - 1;
    let k = Math.min(k0, kmax), frames = [];

    const minX = Math.min(...g.nodes.map((n) => n.x)), maxY = Math.max(...g.nodes.map((n) => n.y));
    const maxX = Math.max(...g.nodes.map((n) => n.x)), minY = Math.min(...g.nodes.map((n) => n.y));
    const px = (n) => ({ x: (n.x - minX) * S + M, y: (maxY - n.y) * S + M });
    const svg = svgRoot(Math.round((maxX - minX) * S + 2 * M), Math.round((maxY - minY) * S + 2 * M), { 'aria-label': 'Grafo pesato: a ogni riduzione le componenti si contraggono in un solo vertice' });
    const [gHull, gEdge, gMark, gWeight, gNode] = ['hulls', 'edges', 'marks', 'weights', 'nodes'].map((c) => s('g', { class: `ct-${c}` }));
    svg.append(gHull, gEdge, gMark, gWeight, gNode);

    el.classList.toggle('is-wide', gname === 'sedici');
    const full = gname === 'sette'; // con pochi archi c'è posto per scrivere anche l'identità
    const E = new Map();
    for (const e of g.edges) {
      const line = s('path', { class: 'ct-e' });
      const id = s('tspan', { class: 'ct-id' }, ''), bg = s('rect', { class: 'ct-bg', y: -8, height: 16 });
      const text = s('g', { class: 'ct-w' }, [bg, s('text', {}, [s('tspan', {}, String(e.w)), id])]);
      gEdge.append(line); gWeight.append(text);
      E.set(e.key, { e, line, text, id, bg });
    }
    // i vertici di tutti i livelli: ognuno sa in quale vertice finisce ai livelli successivi
    const N = all.flatMap((H, lv) => H.nodes.map((n) => {
      const node = s('g', { class: lv ? 'ct-v is-comp' : 'ct-v' }, [s('circle', { r: lv ? RC : R }), s('text', {}, n.id)]);
      if (lv) node.append(s('title', {}, `{${n.members.join(', ')}}`));
      gNode.append(node);
      return { lv, n, node };
    }));
    const inside = all.map((H) => new Map(H.nodes.flatMap((n) => n.members.map((v) => [v, n]))));
    const bends = all.map((H) => offsets(H, full ? 0.52 : 0.42));
    const present = all.map((H) => new Set(H.edges.map((f) => f.e.key)));

    // posizioni e opacità di tutti gli elementi quando si vede il livello L
    function target(L) {
      const t = [];
      for (const { lv, n } of N) {
        const p = px(lv < L ? inside[L].get(n.members[0]) : n);
        t.push(p.x, p.y, lv === L ? 1 : 0);
      }
      for (const { e } of E.values()) {
        const a = px(inside[L].get(e.u)), b = px(inside[L].get(e.v)), o = bends[L].get(e.key) ?? { dx: 0, dy: 0 };
        t.push(a.x, a.y, b.x, b.y, o.dx * S, -o.dy * S, present[L].has(e.key) ? 1 : 0);
      }
      return t;
    }
    let cur = null, goal = null, raf = 0;
    function place(t) {
      cur = t;
      let i = 0;
      for (const { node } of N) {
        node.setAttribute('transform', `translate(${t[i].toFixed(1)},${t[i + 1].toFixed(1)})`);
        node.style.opacity = t[i + 2];
        node.style.pointerEvents = t[i + 2] > 0.5 ? '' : 'none';
        i += 3;
      }
      for (const { line, text } of E.values()) {
        const [x1, y1, x2, y2, ox, oy, op] = t.slice(i, i + 7);
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        line.setAttribute('d', `M${x1.toFixed(1)},${y1.toFixed(1)} Q${(mx + 2 * ox).toFixed(1)},${(my + 2 * oy).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`);
        text.setAttribute('transform', `translate(${(mx + ox).toFixed(1)},${(my + oy).toFixed(1)})`);
        line.style.opacity = text.style.opacity = op;
        i += 7;
      }
    }
    function moveTo(L) {
      const to = target(L);
      if (goal && goal.every((v, i) => v === to[i])) return;
      goal = to;
      cancelAnimationFrame(raf);
      if (!cur || prefersReducedMotion() || document.hidden) return place(to);
      const from = cur, t0 = performance.now(), dur = 800 / getSpeed();
      const step = (now) => {
        const x = Math.min(1, Math.max(0, (now - t0) / dur)), q = x * x * (3 - 2 * x);
        place(to.map((v, i) => from[i] + (v - from[i]) * q));
        if (x < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    // le componenti di (V,F): un tratto spesso lungo gli archi della foresta, prima il bordo e poi l'interno
    function hulls(L, F) {
      const pos = new Map(all[L].nodes.map((n) => [n.id, px(n)])), r = L ? PAD + 4 : PAD;
      const d = F.map((x) => {
        const a = pos.get(x.x), b = pos.get(x.y), o = bends[L].get(x.e.key);
        return `M${a.x},${a.y} Q${(a.x + b.x) / 2 + 2 * o.dx * S},${(a.y + b.y) / 2 - 2 * o.dy * S} ${b.x},${b.y}`;
      }).join(' ');
      return [s('path', { d, class: 'ct-hull out', 'stroke-width': 2 * r + 3 }), s('path', { d, class: 'ct-hull', 'stroke-width': 2 * r })];
    }

    // un pallino sull'arco scelto, vicino al vertice che lo ha scelto
    function mark(L, { at, f }) {
      const pos = new Map(all[L].nodes.map((n) => [n.id, px(n)])), a = pos.get(at), b = pos.get(at === f.x ? f.y : f.x);
      const o = bends[L].get(f.e.key), c = { x: (a.x + b.x) / 2 + 2 * o.dx * S, y: (a.y + b.y) / 2 - 2 * o.dy * S };
      const q = (t) => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y });
      const dist = (L ? RC : R) + 7;
      let t = 0;
      while (t < 0.5 && Math.hypot(q(t).x - a.x, q(t).y - a.y) < dist) t += 0.01;
      return s('circle', { cx: q(t).x.toFixed(1), cy: q(t).y.toFixed(1), r: 4.4, class: 'ct-dot' });
    }

    const sizes = h('div', { class: 'ct-sizes' });
    const tree = h('div', { class: 'ct-tree', 'aria-label': 'Gli archi di T' });
    const note = h('p', { class: 'widget-note', 'aria-live': 'polite' });

    function draw(i) {
      const f = frames[i], L = f.level;
      moveTo(L);
      const blue = new Set((f.stage === 'foresta' ? f.F.map((x) => x.e) : f.stage === 'fine' ? f.T.map((x) => x.e) : []).map((e) => e.key));
      const chosen = new Set((f.stage === 'prim' ? f.A : f.stage === 'selezione' ? f.sel.map((x) => x.f) : []).map((x) => x.e.key));
      for (const [key, { e, line, text, id, bg }] of E) {
        line.setAttribute('class', ['ct-e', blue.has(key) && 'is-blu', chosen.has(key) && 'is-chosen'].filter(Boolean).join(' '));
        text.setAttribute('class', chosen.has(key) || blue.has(key) ? 'ct-w on' : 'ct-w');
        id.textContent = full && L > 0 ? `: ${e.name}` : '';
        const w = String(e.w).length * 8 + 5 + (id.textContent ? 38 : 0);
        bg.setAttribute('x', -w / 2); bg.setAttribute('width', w);
      }
      gHull.replaceChildren(...(f.stage === 'foresta' ? hulls(L, f.F) : []));
      gMark.replaceChildren(...(f.stage === 'selezione' ? f.sel.map((x) => mark(L, x)) : []));

      // la tabella con n_r e m_r: la riga del grafo che si sta guardando è in evidenza
      const seen = Math.max(...frames.slice(0, i + 1).map((x) => x.level));
      sizes.replaceChildren(h('table', {}, [
        h('tr', {}, ['riduzioni r', 'vertici', '⌊n/2ʳ⌋', 'archi'].map((t) => h('th', {}, t))),
        ...all.slice(0, k + 1).map((H, r) => h('tr', { class: [r === L && 'cur', r > seen && 'todo'].filter(Boolean).join(' ') },
          [r, r > seen ? '·' : H.nodes.length, r ? Math.floor(g.nodes.length / 2 ** r) : '–', r > seen ? '·' : H.edges.length].map((c) => h('td', {}, String(c))))),
      ]));
      tree.replaceChildren(h('span', { class: 'ct-lab' }, `T: ${f.T.length} ${f.T.length === 1 ? 'arco' : 'archi'} su ${g.nodes.length - 1}`),
        ...f.T.map(({ e, by }) => h('span', { class: by === 'prim' ? 'ct-chip prim' : 'ct-chip', title: by === 'prim' ? 'Scelto dall\'algoritmo di Prim' : `Scelto dalla riduzione ${by}` }, e.name)));
      note.textContent = f.note;
    }

    ({ frames } = makeFrames(g, k));
    const player = createPlayer({ steps: frames.length, onStep: draw, interval });
    const btns = all.map((_, j) => h('button', {
      type: 'button', class: 'seg-btn', title: j ? `Applica ${j} ${j === 1 ? 'riduzione' : 'riduzioni'} prima di Prim` : 'Applica subito l\'algoritmo di Prim',
      onclick: () => { k = j; ({ frames } = makeFrames(g, k)); player.pause(); sync(); player.setSteps(frames.length); player.play(); },
    }, String(j)));
    const sync = () => btns.forEach((b, j) => { b.classList.toggle('on', j === k); b.setAttribute('aria-pressed', String(j === k)); });
    sync();
    el.append(
      h('div', { class: 'controls' }, h('div', {}, [h('span', { class: 'ctl-label' }, 'Riduzioni k'), h('div', { class: 'seg' }, btns)])),
      h('div', { class: 'ct-cols' }, [svg, sizes]), tree, note, player.el,
    );
  },
});

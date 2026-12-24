import katex from 'katex';
import { defineWidget, h, s, svgRoot, createPlayer } from 'texweb/client';
import { POINTS, run, separation, outline } from './model.js';
import './style.css';

// Il k-clustering a separazione massima con l'algoritmo di Kruskal: a ogni passo si esamina un arco, che
// unisce due cluster (blu) oppure viene scartato (rosso tratteggiato). Il lettore sceglie k e, alla fine,
// può spostare i punti da un cluster all'altro: la separazione non supera mai quella trovata dall'algoritmo.

const S = 58; // pixel per centimetro
const M = 48; // margine attorno ai punti
const PAD = 29; // distanza tra i punti e il contorno del loro cluster

// la posizione del nome di ogni punto, lontano dagli archi che lo toccano: [dx, dy, allineamento]
const UP = [0, -11, 'middle'], DOWN = [0, 20, 'middle'], RIGHT = [10, 5, 'start'];
const LABEL = [UP, UP, DOWN, UP, UP, RIGHT, DOWN, DOWN, UP];

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const name = (i) => `p${SUB[i + 1]}`;
const setName = (C) => `{${C.map(name).join(', ')}}`;
const edgeName = (e) => `(${name(e.p)}, ${name(e.q)})`;
const dec = (w) => w.toFixed(1).replace('.', ',');
// il valore di una distanza in una formula, con ≈ se è arrotondato
const val = (w) => `${Math.abs(w * 10 - Math.round(w * 10)) < 1e-9 ? '=' : '\\approx'} ${dec(w).replace(',', '{,}')}`;
const dTex = (e) => `d(p_${e.p + 1},p_${e.q + 1}) ${val(e.w)}`;
const SEP = '\\operatorname{sep}';

export default defineWidget({
  name: 'clustering',
  params: {
    k: { type: 'integer', default: 3, min: 2, max: 5 }, // il numero di cluster di partenza
    interval: { type: 'number', default: 2300, min: 300 },
  },

  mount(el, { k: k0, interval }) {
    el.classList.add('w-clustering');
    let k = k0, r = run(POINTS, k);
    let custom = null; // il clustering modificato dal lettore, oppure null

    const maxY = Math.max(...POINTS.map((p) => p.y));
    const P = POINTS.map((p) => ({ i: p.i, x: p.x * S + M, y: (maxY - p.y) * S + M }));
    const W = Math.max(...P.map((p) => p.x)) + M, H = Math.max(...P.map((p) => p.y)) + M;
    const svg = svgRoot(Math.round(W), Math.round(H), { 'aria-label': 'Nove punti del piano, raggruppati in cluster un arco alla volta' });
    const [gHull, gEdge, gSep, gPoint] = ['hulls', 'edges', 'sep', 'points'].map((c) => s('g', { class: `cl-${c}` }));
    svg.append(gHull, gEdge, gSep, gPoint);

    const dots = P.map((p) => {
      const g = s('g', {
        class: 'cl-p', transform: `translate(${p.x},${p.y})`, tabindex: 0, role: 'button', 'aria-label': `Sposta ${name(p.i)} nel cluster successivo`,
        onclick: () => move(p.i),
        onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); move(p.i); } },
      }, [
        s('circle', { r: 15, class: 'hit' }), s('circle', { r: 5, class: 'dot' }),
        s('text', { x: LABEL[p.i][0], y: LABEL[p.i][1], 'text-anchor': LABEL[p.i][2] }, ['p', s('tspan', { dy: 4, class: 'ix' }, String(p.i + 1))]),
      ]);
      gPoint.append(g);
      return g;
    });

    const f1 = (x) => x.toFixed(1);
    // il contorno di un cluster; il modello ha l'asse y verso l'alto, qui è verso il basso
    function hull(C, cls) {
      const o = outline(C.map((i) => ({ x: P[i].x, y: -P[i].y })), PAD);
      if (o.circle) return s('circle', { cx: o.circle.x, cy: -o.circle.y, r: PAD, class: cls });
      const at = (a, t) => `${f1(a.x + PAD * Math.cos((t * Math.PI) / 180))},${f1(-(a.y + PAD * Math.sin((t * Math.PI) / 180)))}`;
      const d = o.arcs.map((a, j) => `${j ? 'L' : 'M'}${at(a, a.a0)} A${PAD},${PAD} 0 ${a.a1 - a.a0 > 180 ? 1 : 0} 0 ${at(a, a.a1)}`).join(' ');
      return s('path', { d: `${d} Z`, class: cls });
    }
    const line = (e, cls) => s('line', { x1: P[e.p].x, y1: P[e.p].y, x2: P[e.q].x, y2: P[e.q].y, class: cls });

    const eq = h('div', { class: 'eq-line', 'aria-live': 'polite' });
    const note = h('p', { class: 'widget-note' });
    const order = h('div', { class: 'cl-order', 'aria-label': 'Gli archi esaminati, in ordine di distanza' });
    const tex = (src) => { const span = h('span'); katex.render(src, span, { throwOnError: false }); eq.replaceChildren(span); };

    // i cluster si colorano soltanto alla fine: il colore è quello della posizione nella lista
    const drawHulls = (clusters, colored, hot = () => false) => gHull.replaceChildren(
      ...clusters.map((C, c) => hull(C, ['cl-hull', colored && `c${c + 1}`, hot(C) && 'hot'].filter(Boolean).join(' '))));
    const drawDots = (clusters, colored, hot = []) => clusters.forEach((C, c) => C.forEach((i) => {
      dots[i].setAttribute('class', ['cl-p', colored && `c${c + 1}`, hot.includes(i) && 'hot'].filter(Boolean).join(' '));
    }));

    function draw(n) {
      custom = null;
      const f = r.frames[n], cur = f.cur >= 0 ? r.edges[f.cur] : null, end = f.type === 'end';
      drawHulls(f.clusters, end, (C) => cur && C.includes(cur.p));
      drawDots(f.clusters, end, cur ? [cur.p, cur.q] : []);
      gEdge.replaceChildren(
        ...(cur ? [line(cur, 'cl-halo')] : []),
        ...f.dropped.map((j) => line(r.edges[j], 'cl-e is-rosso')), ...f.picked.map((j) => line(r.edges[j], 'cl-e is-blu')));
      gSep.replaceChildren(...(end ? [line(r.sep, 'cl-s')] : []));
      const seen = f.picked.length + f.dropped.length;
      order.replaceChildren(...r.edges.slice(0, r.examined + 1).map((e, j) => h('span', {
        class: ['cl-chip', f.picked.includes(j) && 'is-blu', f.dropped.includes(j) && 'is-rosso', j === f.cur && 'cur',
          end && j === r.examined && 'next', j >= seen && !(end && j === r.examined) && 'todo'].filter(Boolean).join(' '),
      }, [h('span', { class: 'nm' }, edgeName(e)), h('span', { class: 'wt' }, dec(e.w))])));

      if (end) {
        const same = r.next === r.sep;
        tex(`d^* = ${dTex(r.next)} \\qquad ${SEP}(\\mathcal{C}^*) = ${dTex(r.sep)}`);
        note.textContent = `Restano ${k} cluster e l'algoritmo si ferma. L'arco successivo sarebbe ${edgeName(r.next)}, ${same
          ? 'che collega due cluster diversi: la separazione è proprio d*.'
          : `ma i suoi estremi stanno già nello stesso cluster: la separazione è data da ${edgeName(r.sep)} ed è maggiore di d*.`}`;
        return;
      }
      tex(`|\\mathcal{C}| = ${f.clusters.length}`);
      note.textContent = f.type === 'start' ? 'All\'inizio ogni punto è un cluster a sé.'
        : f.type === 'drop' ? `L'arco ${edgeName(cur)} ha entrambi gli estremi nel cluster ${setName(f.A)}, quindi viene scartato.`
          : `L'arco ${edgeName(cur)} collega due cluster diversi, ${setName(f.A)} e ${setName(f.B)}, che diventano un unico cluster.`;
    }

    // il punto i passa al cluster successivo; l'ultimo punto di un cluster non si sposta, perché un
    // k-clustering non ha cluster vuoti
    function move(i) {
      const last = r.frames.length - 1;
      const from = custom ?? r.clusters.map((C) => [...C]);
      player.pause();
      if (player.index !== last) player.go(last);
      const c = from.findIndex((C) => C.includes(i));
      if (from[c].length === 1) {
        custom = from;
        note.textContent = `${name(i)} è l'unico punto del suo cluster: spostandolo il cluster resterebbe vuoto.`;
        return;
      }
      custom = from.map((C, j) => (j === c ? C.filter((x) => x !== i) : j === (c + 1) % k ? [...C, i].sort((a, b) => a - b) : C));
      const sep = separation(r.edges, custom);
      // anche con i cluster in un altro ordine il clustering è lo stesso
      const key = (Cs) => Cs.map((C) => C.join('-')).sort().join('|');
      if (key(custom) === key(r.clusters)) { draw(last); return; }
      drawHulls(custom, true);
      drawDots(custom, true);
      gEdge.replaceChildren();
      gSep.replaceChildren(line(sep, 'cl-s'));
      tex(`${SEP}(\\mathcal{C}') = ${dTex(sep)} \\;${sep.w < r.sep.w ? '<' : '='}\\; ${SEP}(\\mathcal{C}^*) ${val(r.sep.w)}`);
      note.textContent = `Un altro ${k}-clustering, C′: i due punti più vicini in cluster diversi sono ${name(sep.p)} e ${name(sep.q)}. La separazione non è maggiore di quella trovata dall'algoritmo.`;
    }

    const player = createPlayer({ steps: r.frames.length, onStep: (n) => draw(n), interval });
    const ks = [2, 3, 4, 5].map((v) => h('button', {
      type: 'button', class: v === k ? 'seg-btn on' : 'seg-btn', 'aria-pressed': String(v === k),
      onclick: () => {
        k = v; r = run(POINTS, k);
        ks.forEach((b, j) => { b.classList.toggle('on', j + 2 === k); b.setAttribute('aria-pressed', String(j + 2 === k)); });
        player.setSteps(r.frames.length);
        player.play();
      },
    }, `k = ${v}`));
    const reset = h('button', { type: 'button', class: 'seg-btn', title: 'Torna al clustering dell\'algoritmo', onclick: () => { player.pause(); player.go(r.frames.length - 1); } }, 'Risultato');
    el.append(
      h('div', { class: 'controls' }, [h('div', { class: 'seg' }, ks), h('div', { class: 'seg' }, reset)]),
      svg, eq, note, order, player.el,
      h('p', { class: 'widget-note hint' }, 'Cliccando su un punto, questo passa al cluster successivo: si può provare a ottenere una separazione più grande di quella dell\'algoritmo.'),
    );
  },
});

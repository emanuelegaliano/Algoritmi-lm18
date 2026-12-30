// Disegno SVG di un grafo orientato pesato (modello in digraph.js), usato dai widget sui cammini minimi.
// Gli stati si danno con le classi: is-neg (arco di un ciclo negativo), is-min (arco di un cammino minimo),
// is-tree (arco dell'albero), is-out (arco escluso) e on (alone) per gli archi; is-src, is-hl, is-dim e
// is-target per i vertici. Il colore di un arco è quello del testo (color), così linea e punta coincidono.
import { s, svgRoot } from 'texweb/client';
import { curve } from './digraph.js';
import './digraph-view.css';

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// il punto di parametro t e il tratto della curva di Bézier da 0 a t, con l'algoritmo di de Casteljau
function split([p0, p1, p2, p3], t) {
  const a = lerp(p0, p1, t), b = lerp(p1, p2, t), c = lerp(p2, p3, t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
  return { at: f, left: [p0, a, d, f], right: [f, e, c, p3] };
}

// il parametro in cui la curva entra nel cerchio di raggio r attorno al suo ultimo punto
function enter(c, r) {
  let lo = 0.5, hi = 1;
  for (let i = 0; i < 30; i++) {
    const t = (lo + hi) / 2, [x, y] = split(c, t).at;
    if (Math.hypot(x - c[3][0], y - c[3][1]) > r) lo = t; else hi = t;
  }
  return lo;
}

export function digraphView(g, { label, scale = 72, margin = 34, radius = 14, onNode = null }) {
  const xs = g.nodes.map((n) => n.x), ys = g.nodes.map((n) => n.y);
  const curves = new Map(g.edges.map((e) => [e.key, curve(g, e)]));
  // un arco curvo può uscire dal rettangolo dei vertici
  for (const c of curves.values()) ys.push(split(c, 0.5).at[1]);
  const minX = Math.min(...xs), maxY = Math.max(...ys);
  const px = ([x, y]) => [(x - minX) * scale + margin, (maxY - y) * scale + margin];
  const svg = svgRoot(Math.round((Math.max(...xs) - minX) * scale + 2 * margin), Math.round((maxY - Math.min(...ys)) * scale + 2 * margin), { 'aria-label': label });
  svg.classList.add('dg');
  const [gHalo, gArc, gWeight, gNode, gDist] = ['halos', 'arcs', 'weights', 'nodes', 'dists'].map((c) => s('g', { class: `dg-${c}` }));
  svg.append(gHalo, gArc, gWeight, gNode, gDist);
  const f = (v) => v.toFixed(1);

  const A = new Map(), V = new Map(), D = new Map();
  for (const e of g.edges) {
    const c = curves.get(e.key).map(px), head = 9, tip = split(c, enter(c, radius + 1)).at, base = split(c, enter(c, radius + head));
    const start = 1 - enter([...c].reverse(), radius);
    const [, p1, p2, p3] = base.left, from = split(base.left, Math.min(0.9, start)).right;
    const dx = tip[0] - p3[0], dy = tip[1] - p3[1], len = Math.hypot(dx, dy) || 1, nx = (-dy / len) * 4.4, ny = (dx / len) * 4.4;
    const d = `M${f(from[0][0])},${f(from[0][1])} C${from.slice(1).map((p) => `${f(p[0])},${f(p[1])}`).join(' ')}`;
    const halo = s('path', { d, class: 'dg-halo' });
    const arc = s('g', { class: 'dg-arc' }, [
      s('path', { d, class: 'dg-line' }),
      s('path', { d: `M${f(tip[0])},${f(tip[1])} L${f(p3[0] + nx)},${f(p3[1] + ny)} L${f(p3[0] - nx)},${f(p3[1] - ny)} Z`, class: 'dg-head' }),
    ]);
    const [wx, wy] = split(c, e.pos).at, w = s('text', { x: f(wx), y: f(wy), class: 'dg-w' }, String(e.w).replace('-', '−'));
    gHalo.append(halo); gArc.append(arc); gWeight.append(w);
    A.set(e.key, { arc, halo, w });
  }
  for (const n of g.nodes) {
    const [x, y] = px([n.x, n.y]), a = ((n.lab ?? 90) * Math.PI) / 180;
    const node = s('g', { class: 'dg-v', transform: `translate(${f(x)},${f(y)})` }, [s('circle', { r: radius }), s('text', {}, n.id)]);
    if (onNode) {
      node.classList.add('click');
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', `Vertice ${n.id}`);
      node.addEventListener('click', () => onNode(n.id));
      node.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onNode(n.id); } });
    }
    gNode.append(node);
    V.set(n.id, node);
    // le etichette di lato si allineano al bordo del vertice, così anche −∞ non lo copre
    const cos = Math.cos(a), sin = Math.sin(a), anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
    const dist = s('text', { x: f(x + cos * (radius + 5)), y: f(y - sin * (radius + 11)), 'text-anchor': anchor, class: 'dg-d' });
    gDist.append(dist);
    D.set(n.id, dist);
  }

  const cls = (base, extra) => [base, extra].flat().filter(Boolean).join(' ');
  return {
    svg,
    arc(key, state, on = false) {
      const a = A.get(key);
      a.arc.setAttribute('class', cls('dg-arc', state));
      a.w.setAttribute('class', cls('dg-w', state));
      a.halo.setAttribute('class', cls('dg-halo', on && 'on'));
    },
    node(id, state) { V.get(id).setAttribute('class', cls(onNode ? 'dg-v click' : 'dg-v', state)); },
    dist(id, text, state) { const d = D.get(id); d.textContent = text; d.setAttribute('class', cls('dg-d', state)); },
  };
}

// una distanza come testo: ∞ con il segno, e il meno tipografico
export const showDist = (v) => (v === Infinity ? '+∞' : v === -Infinity ? '−∞' : String(v).replace('-', '−'));

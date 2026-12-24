// La pre-elaborazione dell'algoritmo di Prim, senza grafica: le riduzioni (una fase di Borůvka e la contrazione
// delle componenti), l'algoritmo di Prim sul multigrafo rimasto e la ricostruzione del minimum spanning tree.
// Lo script che genera le figure TikZ del PDF usa le stesse funzioni e le stesse coordinate.
//
// Un livello H è un multigrafo { nodes: [{ id, members, x, y }], edges: [{ e, x, y }] }: members sono i vertici
// del grafo iniziale contratti nel vertice id, ed e è l'arco del grafo iniziale da cui proviene l'arco (x, y),
// quindi e.key fa da identificatore e orig_0 è già scritto nell'arco.
import { graph as mstGraph, cmp } from '../mst/model.js';

const GRAPHS = {
  // sedici vertici su una griglia irregolare: ⌈lg lg 16⌉ = 2 riduzioni
  sedici: {
    nodes: {
      a: [0, 3.15], b: [1.4, 3.27], c: [2.65, 3.2], d: [4.05, 3.2], e: [-0.1, 2.15], f: [1.45, 2], g: [2.7, 2.1], h: [4.17, 2.05],
      i: [0.05, 1.05], j: [1.25, 1.1], k: [2.8, 1], l: [4.05, 1.13], m: [0, 0], n: [1.35, -0.1], o: [2.65, 0.05], p: [4.1, -0.05],
    },
    edges: [
      ['a', 'b', 22], ['a', 'e', 12], ['b', 'c', 19], ['b', 'f', 6], ['c', 'd', 20], ['c', 'g', 15], ['d', 'h', 1], ['e', 'i', 17],
      ['f', 'g', 2], ['f', 'j', 18], ['g', 'h', 11], ['h', 'l', 16], ['i', 'j', 8], ['i', 'm', 4], ['j', 'k', 5], ['j', 'n', 3],
      ['k', 'l', 21], ['k', 'o', 14], ['l', 'p', 10], ['m', 'n', 7], ['n', 'o', 9], ['o', 'p', 13],
    ],
  },
};

// dove disegnare i vertici contratti: senza una posizione scelta a mano, nel baricentro dei loro vertici
const LAYOUT = {
  sette: { 1: { a: { id: 'A', x: 0.35, y: 1.05 }, e: { id: 'B', x: 3.65, y: 1.05 } } },
  sedici: { 2: { a: { x: 0.55, y: 1.6 }, b: { x: 3.55, y: 1.6 } } },
};

export function graph(name) {
  const def = GRAPHS[name];
  if (!def) return mstGraph('sette');
  const nodes = Object.entries(def.nodes).map(([id, [x, y]]) => ({ id, x, y }));
  const edges = def.edges.map(([u, v, w]) => ({ u, v, w, key: `${u}-${v}`, name: `(${u},${v})` }));
  return { name, nodes, edges, ids: nodes.map((n) => n.id).sort() };
}

export const firstLevel = (g) => ({
  nodes: g.nodes.map((n) => ({ id: n.id, members: [n.id], x: n.x, y: n.y })),
  edges: g.edges.map((e) => ({ e, x: e.u, y: e.v })),
});

const less = (a, b) => cmp(a.e, b.e) < 0;

// le componenti connesse di (V(H), F), numerate nell'ordine in cui si incontra il loro primo vertice
export function components(H, F) {
  const adj = new Map(H.nodes.map((n) => [n.id, []])), comp = new Map();
  for (const f of F) { adj.get(f.x).push(f.y); adj.get(f.y).push(f.x); }
  const comps = [];
  for (const n of H.nodes) {
    if (comp.has(n.id)) continue;
    const C = [], stack = [n.id];
    comp.set(n.id, comps.length);
    while (stack.length) {
      const x = stack.pop();
      C.push(x);
      for (const y of adj.get(x)) if (!comp.has(y)) { comp.set(y, comps.length); stack.push(y); }
    }
    comps.push(C);
  }
  return { comps, comp };
}

// Mst-Reduce: ogni vertice seleziona il suo arco incidente minimo, e le componenti si contraggono
export function reduce(H, layout = {}) {
  const sel = H.nodes.map((n) => {
    const inc = H.edges.filter((f) => f.x === n.id || f.y === n.id);
    return { at: n.id, f: inc.reduce((m, f) => (less(f, m) ? f : m)) };
  });
  const F = [...new Set(sel.map((s) => s.f))].sort((a, b) => cmp(a.e, b.e));
  const { comps, comp } = components(H, F), byId = new Map(H.nodes.map((n) => [n.id, n]));
  const nodes = comps.map((C, i) => {
    const members = C.flatMap((x) => byId.get(x).members).sort(), at = layout[members[0]];
    const mean = (k) => C.reduce((s, x) => s + byId.get(x)[k] * byId.get(x).members.length, 0) / members.length;
    return { id: at?.id ?? String(i + 1), members, x: at?.x ?? mean('x'), y: at?.y ?? mean('y') };
  });
  const edges = H.edges.filter((f) => comp.get(f.x) !== comp.get(f.y))
    .map((f) => ({ e: f.e, x: nodes[comp.get(f.x)].id, y: nodes[comp.get(f.y)].id }));
  return { sel, F, comps, next: { nodes, edges } };
}

// l'algoritmo di Prim su un multigrafo: conserva l'arco che realizza la chiave minima, non il solo estremo
export function prim(H) {
  const inT = new Set([H.nodes[0].id]), A = [];
  while (inT.size < H.nodes.length) {
    const f = H.edges.filter((h) => inT.has(h.x) !== inT.has(h.y)).reduce((m, h) => (less(h, m) ? h : m));
    A.push(f);
    inT.add(f.x); inT.add(f.y);
  }
  return A;
}

// Prim-Reduce: al più k riduzioni, poi Prim. Restituisce i livelli attraversati e gli archi del grafo iniziale
export function primReduce(g, k) {
  const levels = [{ H: firstLevel(g) }], T = [];
  for (let i = 1; i <= k; i++) {
    const cur = levels[levels.length - 1];
    if (cur.H.nodes.length === 1) break;
    Object.assign(cur, reduce(cur.H, LAYOUT[g.name]?.[i]));
    T.push(...cur.F.map((f) => f.e));
    levels.push({ H: cur.next });
  }
  const last = levels[levels.length - 1].H, A = prim(last);
  return { levels, last, A, T: [...T, ...A.map((f) => f.e)] };
}

// di quanto spostare di lato il punto medio di ogni arco, perché gli archi paralleli non si sovrappongano: un
// vettore (dx, dy) per arco, in ordine di peso dall'alto verso il basso
export function offsets(H, gap) {
  const pos = new Map(H.nodes.map((n) => [n.id, n])), groups = new Map();
  for (const f of H.edges) {
    const k = [f.x, f.y].sort().join('|');
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  const out = new Map();
  for (const fs of groups.values()) {
    fs.sort((a, b) => cmp(a.e, b.e));
    const p = pos.get(fs[0].x), q = pos.get(fs[0].y), len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    let nx = -(q.y - p.y) / len, ny = (q.x - p.x) / len;
    if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
    fs.forEach((f, i) => {
      const d = ((fs.length - 1) / 2 - i) * gap;
      out.set(f.e.key, { dx: nx * d, dy: ny * d });
    });
  }
  return out;
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// i fotogrammi del widget: il livello da disegnare, la fase (stage), gli archi in evidenza e quelli già in T
export function frames(g, k) {
  const { levels, last, A, T } = primReduce(g, k), out = [], done = [];
  const L = levels.length - 1;
  const size = (H) => `${count(H.nodes.length, 'vertice', 'vertici')} e ${count(H.edges.length, 'arco', 'archi')}`;
  out.push({ level: 0, stage: 'inizio', T: [], note: `Il grafo iniziale ha ${size(levels[0].H)}.${k ? '' : ' Senza riduzioni, si applica subito l\'algoritmo di Prim.'}` });
  for (let i = 0; i < L; i++) {
    const { sel, F, comps, next } = levels[i];
    out.push({ level: i, stage: 'selezione', sel, T: [...done], note: `Riduzione ${i + 1}: ogni vertice sceglie il suo arco incidente di peso minimo.` });
    done.push(...F.map((f) => ({ e: f.e, by: i + 1 })));
    out.push({
      level: i, stage: 'foresta', F, comps, T: [...done],
      note: `Riduzione ${i + 1}: gli archi scelti sono ${F.length}, ed entrano in T. Formano ${count(comps.length, 'componente', 'componenti')}, ognuna con almeno due vertici.`,
    });
    const gone = levels[i].H.edges.length - next.edges.length;
    out.push({
      level: i + 1, stage: 'contratto', T: [...done],
      note: `Riduzione ${i + 1}: ogni componente diventa un vertice. ${gone === 1 ? 'L\'arco interno viene eliminato' : `I ${gone} archi interni vengono eliminati`}, e resta un grafo con ${next.edges.length ? size(next) : '1 vertice e nessun arco'}.`,
    });
  }
  if (last.nodes.length === 1) out[out.length - 1].note += ' Con un solo vertice non serve applicare l\'algoritmo di Prim.';
  A.forEach((f, j) => {
    done.push({ e: f.e, by: 'prim' });
    out.push({ level: L, stage: 'prim', A: A.slice(0, j + 1), T: [...done], note: `Prim sceglie l'arco di peso ${f.e.w}, che ${L ? 'nel grafo iniziale ' : ''}è ${f.e.name}.` });
  });
  out.push({
    level: 0, stage: 'fine', T: [...done],
    note: `Ricostruzione: nel grafo iniziale, i ${T.length} archi di T formano un minimum spanning tree, di peso ${T.reduce((s, e) => s + e.w, 0)}.`,
  });
  return { frames: out, levels };
}

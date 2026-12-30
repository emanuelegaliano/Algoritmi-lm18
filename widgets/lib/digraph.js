// Grafi orientati pesati e cammini minimi, senza grafica: i grafi del capitolo sui cammini minimi, le
// distanze da una sorgente, il grafo dei cammini minimi e i suoi alberi. Lo script che genera le figure
// TikZ del PDF usa gli stessi grafi e le stesse coordinate, così le due versioni mostrano gli stessi dati.

// le coordinate dei vertici sono in centimetri, con l'asse y verso l'alto come in TikZ, e il terzo numero è
// la direzione, in gradi, in cui si scrive la distanza accanto al vertice. Il quarto campo di un arco, se
// c'è, è la curvatura: di quanti centimetri il suo punto medio si sposta a destra di chi lo percorre. Il
// quinto è la posizione del peso lungo l'arco, da 0 a 1 (di norma a metà).
// L'ordine degli archi è anche quello delle liste di adiacenza, e quindi delle visite
export const GRAPHS = {
  // il grafo degli esempi su cammini e distanze: il ciclo b, c, d ha peso negativo
  undici: {
    nodes: {
      a: [0, 2.6, 90], b: [2.3, 2.6, 90], c: [4.2, 2.6, 90], m: [2, 1.4, 0], d: [4.2, 1.3, -90], e: [6, 1.3, 90],
      h: [0, 0, 180], f: [1.5, 0, 55], g: [3, 0, 0], i: [4.5, 0, -90], l: [6, 0, -90],
    },
    edges: [
      ['a', 'b', 5], ['a', 'f', 4], ['a', 'h', 1], ['a', 'm', 2], ['b', 'c', 1], ['c', 'd', 2], ['d', 'b', -4],
      ['d', 'e', 3], ['f', 'g', 2], ['g', 'h', -1, -0.75], ['h', 'f', 2], ['i', 'l', 4], ['m', 'g', 3],
    ],
  },
  // il grafo degli esempi sul grafo e sull'albero dei cammini minimi: nessun ciclo ha peso negativo
  otto: {
    nodes: {
      a: [0, 3.5, 180], b: [3, 3.5, 0], m: [2.3, 2.6, 90], h: [0, 1.5, 180], f: [1.6, 1.5, 90], g: [3.5, 1.5, 0],
      i: [0.5, 0, 180], l: [2.7, 0, 0],
    },
    edges: [
      ['a', 'b', 5], ['a', 'h', 1], ['a', 'm', 2], ['a', 'f', 4], ['h', 'i', 3], ['h', 'f', 2], ['f', 'g', 2],
      ['f', 'i', 1, 0, 0.66], ['f', 'l', 5, 0, 0.66], ['m', 'f', 1], ['m', 'g', 3], ['i', 'l', 4], ['b', 'g', 1], ['g', 'h', -1, -0.65],
    ],
  },
};

export const keyOf = (u, v) => `${u}>${v}`;

export function digraph(name) {
  const def = GRAPHS[name] ?? GRAPHS.undici;
  const nodes = Object.entries(def.nodes).map(([id, [x, y, lab]]) => ({ id, x, y, lab }));
  const edges = def.edges.map(([u, v, w, bend = 0, pos = 0.5]) => ({ u, v, w, bend, pos, key: keyOf(u, v), name: `(${u},${v})` }));
  return build(nodes, edges);
}

export function build(nodes, edges) {
  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) adj.get(e.u).push(e);
  return { nodes, edges, adj, byKey: new Map(edges.map((e) => [e.key, e])), ids: nodes.map((n) => n.id).sort() };
}

export function reachable(g, from) {
  const seen = new Set(from), stack = [...from];
  while (stack.length) for (const e of g.adj.get(stack.pop())) if (!seen.has(e.v)) { seen.add(e.v); stack.push(e.v); }
  return seen;
}

// δ(s, v) per ogni v: dopo |V| - 1 passate su tutti gli archi, un arco che migliora ancora una distanza
// rivela un ciclo di peso negativo, e tutti i vertici che si raggiungono da lì hanno distanza -∞
export function distances(g, s) {
  const d = Object.fromEntries(g.ids.map((v) => [v, Infinity]));
  d[s] = 0;
  for (let i = 1; i < g.ids.length; i++) for (const e of g.edges) d[e.v] = Math.min(d[e.v], d[e.u] + e.w);
  const bad = g.edges.filter((e) => d[e.u] + e.w < d[e.v]).map((e) => e.v);
  for (const v of reachable(g, bad)) d[v] = -Infinity;
  return d;
}

// gli archi del grafo dei cammini minimi da s: quelli con δ(s, u) finita e δ(s, v) = δ(s, u) + w(u, v)
export const minEdges = (g, d) => g.edges.filter((e) => Number.isFinite(d[e.u]) && d[e.u] + e.w === d[e.v]);

// la visita da s che usa soltanto gli archi dati: i vertici nell'ordine di scoperta, ognuno con il predecessore
export function visit(g, s, edges, kind = 'dfs') {
  const ok = new Set(edges.map((e) => e.key)), pred = new Map([[s, null]]), order = [{ v: s, e: null }];
  const found = (e) => { pred.set(e.v, e.u); order.push({ v: e.v, e }); };
  if (kind === 'bfs') {
    for (const queue = [s]; queue.length;) {
      for (const e of g.adj.get(queue.shift())) if (ok.has(e.key) && !pred.has(e.v)) { found(e); queue.push(e.v); }
    }
  } else {
    const go = (u) => { for (const e of g.adj.get(u)) if (ok.has(e.key) && !pred.has(e.v)) { found(e); go(e.v); } };
    go(s);
  }
  return { pred, order };
}

// il cammino dalla radice a v, ricostruito a ritroso con i predecessori
export function pathTo(pred, v) {
  const path = [];
  for (let x = v; x !== null; x = pred.get(x)) path.unshift(x);
  return path;
}

export const pathEdges = (g, path) => path.slice(1).map((v, i) => g.byKey.get(keyOf(path[i], v)));
export const weight = (g, path) => pathEdges(g, path).reduce((sum, e) => sum + e.w, 0);

// un arco come curva di Bézier cubica [p0, p1, p2, p3], dal centro di u al centro di v
export function curve(g, e) {
  const at = (id) => { const n = g.nodes.find((x) => x.id === id); return [n.x, n.y]; };
  const [x0, y0] = at(e.u), [x3, y3] = at(e.v), len = Math.hypot(x3 - x0, y3 - y0);
  // la normale a destra di chi percorre l'arco; il punto medio della curva dista 3/4 della distanza dei punti di controllo
  const nx = (y3 - y0) / len, ny = -(x3 - x0) / len, k = (e.bend * 4) / 3;
  const ctrl = (t) => [x0 + (x3 - x0) * t + nx * k, y0 + (y3 - y0) * t + ny * k];
  return [[x0, y0], ctrl(e.bend ? 0.2 : 1 / 3), ctrl(e.bend ? 0.8 : 2 / 3), [x3, y3]];
}

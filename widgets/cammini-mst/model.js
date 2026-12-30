// Grafi non orientati per il confronto tra alberi dei cammini minimi e minimum spanning tree, senza grafica.
// Lo script che genera le figure TikZ del PDF usa gli stessi grafi e gli stessi alberi.

// le coordinate dei vertici sono in centimetri, con l'asse y verso l'alto come in TikZ
export const GRAPHS = {
  triangolo: {
    nodes: { s: [1.1, 1.5], a: [0, 0], b: [2.2, 0] },
    edges: [['a', 's', 2], ['b', 's', 2], ['a', 'b', 1]],
  },
  clessidra: {
    nodes: { a: [0, 0], b: [2.2, 0], c: [1.1, 1.3], d: [0, 2.6], e: [2.2, 2.6] },
    edges: [['a', 'b', 1], ['a', 'c', 2], ['b', 'c', 2], ['c', 'd', 2], ['c', 'e', 2], ['d', 'e', 1]],
  },
};

export function graph(name) {
  const def = GRAPHS[name] ?? GRAPHS.clessidra;
  const nodes = Object.entries(def.nodes).map(([id, [x, y]]) => ({ id, x, y }));
  const edges = def.edges.map(([u, v, w]) => ({ u, v, w, key: `${u}-${v}`, name: `(${u},${v})` }));
  return { nodes, edges, byKey: new Map(edges.map((e) => [e.key, e])), ids: nodes.map((n) => n.id).sort() };
}

// un albero, dato dalle chiavi dei suoi archi, con la segnatura (i pesi in ordine crescente) e il peso
function tree(g, keys) {
  const sig = keys.map((k) => g.byKey.get(k).w).sort((x, y) => x - y);
  return { keys, sig, w: sig.reduce((a, b) => a + b, 0) };
}

// l'albero dei cammini minimi da s: le distanze si calcolano rilassando ogni arco nei due versi, e in questi
// grafi ogni vertice ha un solo predecessore possibile, quindi l'albero è unico
export function sptree(g, s) {
  const d = Object.fromEntries(g.ids.map((v) => [v, Infinity])), pred = {};
  d[s] = 0;
  const arcs = g.edges.flatMap((e) => [[e.u, e.v, e], [e.v, e.u, e]]);
  for (let i = 1; i < g.ids.length; i++) for (const [u, v, e] of arcs) if (d[u] + e.w < d[v]) { d[v] = d[u] + e.w; pred[v] = e.key; }
  return { ...tree(g, g.ids.filter((v) => v !== s).map((v) => pred[v])), d };
}

// un minimum spanning tree, con l'algoritmo di Kruskal
export function mst(g) {
  const comp = Object.fromEntries(g.ids.map((v) => [v, v])), keys = [];
  for (const e of [...g.edges].sort((x, y) => x.w - y.w)) {
    const a = comp[e.u], b = comp[e.v];
    if (a === b) continue;
    for (const v of g.ids) if (comp[v] === b) comp[v] = a;
    keys.push(e.key);
  }
  return tree(g, keys);
}

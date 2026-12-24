// La segnatura degli spanning tree, senza grafica: le soglie, le componenti connesse di G_λ e il confronto
// tra lo spanning tree di Kruskal e gli altri. Il grafo e l'algoritmo di Kruskal sono quelli del widget mst,
// e lo script che genera le figure TikZ del PDF usa le stesse funzioni.
import { graph, runKruskal, blueTrees, spanningTrees } from '../mst/model.js';

// la segnatura di un insieme di archi: i loro pesi in ordine non decrescente
export const signature = (g, keys) => keys.map((k) => g.byKey.get(k).w).sort((x, y) => x - y);

export const countUpTo = (sig, lambda) => sig.filter((w) => w <= lambda).length;

// le componenti connesse di G_λ, il grafo con i soli archi di peso al più λ
export const components = (g, lambda) => blueTrees(g, Object.fromEntries(g.edges.filter((e) => e.w <= lambda).map((e) => [e.key, 'blu'])));

// una riga per la situazione iniziale (lambda nullo) e una per ogni peso distinto: le componenti di G_λ, il
// loro numero c, di quanto è diminuito, e i colori che Kruskal ha dato agli archi di peso al più λ
export function thresholds(g) {
  const { colors } = runKruskal(g);
  const weights = [...new Set(g.edges.map((e) => e.w))].sort((x, y) => x - y);
  const rows = [{ lambda: null, comps: g.ids.map((v) => [v]), c: g.ids.length, drop: null, colors: {} }];
  for (const lambda of weights) {
    const comps = components(g, lambda);
    rows.push({
      lambda, comps, c: comps.length, drop: rows[rows.length - 1].c - comps.length,
      colors: Object.fromEntries(g.edges.filter((e) => e.w <= lambda).map((e) => [e.key, colors[e.key]])),
    });
  }
  return rows;
}

export const kruskalTree = (g) => {
  const { colors } = runKruskal(g);
  return g.edges.filter((e) => colors[e.key] === 'blu').map((e) => e.key);
};

const lex = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

// gli altri spanning tree, in ordine lessicografico di segnatura
export function otherTrees(g) {
  const tk = [...kruskalTree(g)].sort().join();
  return spanningTrees(g).filter((t) => [...t].sort().join() !== tk)
    .map((keys) => ({ keys, sig: signature(g, keys) })).sort((s, t) => lex(s.sig, t.sig));
}

export { graph };

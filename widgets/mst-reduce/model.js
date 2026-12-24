// Le strutture dati della procedura Mst-Reduce, senza grafica, sul grafo d'esempio con quattro vertici. Ogni
// fotogramma contiene una copia completa dello stato, quindi disegnarlo non dipende da quelli precedenti.

export const NODES = { 1: [0, 1.7], 2: [2.6, 1.7], 3: [0, 0], 4: [2.6, 0] };
export const EDGES = [
  { id: 1, u: 1, v: 2, w: 2 }, { id: 2, u: 1, v: 3, w: 7 }, { id: 3, u: 3, v: 4, w: 3 }, { id: 4, u: 2, v: 4, w: 5 }, { id: 5, u: 1, v: 4, w: 6 },
];
export const VERTICES = [1, 2, 3, 4];

export function run() {
  const adj = Object.fromEntries(VERTICES.map((u) => [u, EDGES.filter((e) => e.u === u || e.v === u)]));
  const selected = new Set(), LF = [], adjF = Object.fromEntries(VERTICES.map((u) => [u, []]));
  let comp = null, q = 0;
  const kept = [], dropped = [], frames = [];
  const emit = (f) => frames.push({
    cur: null, vertex: null, fresh: false, selected: new Set(selected), LF: [...LF],
    adjF: Object.fromEntries(VERTICES.map((u) => [u, [...adjF[u]]])), comp: comp && { ...comp }, q, kept: [...kept], dropped: [...dropped], ...f,
  });
  emit({ stage: 'inizio', note: 'All\'inizio il campo selected di ogni arco vale FALSE, e le liste della foresta (V,F) sono vuote.' });
  for (const u of VERTICES) {
    const e = adj[u].reduce((m, f) => (f.w < m.w || (f.w === m.w && f.id < m.id) ? f : m));
    const list = adj[u].map((f) => `e${f.id}`).join(', '), fresh = !selected.has(e.id);
    if (fresh) { selected.add(e.id); LF.unshift(e.id); adjF[e.u].unshift(e.id); adjF[e.v].unshift(e.id); }
    emit({
      stage: 'selezione', vertex: u, cur: e.id, fresh,
      note: `Vertice ${u}: tra ${list} l'arco minimo è e${e.id}, di peso ${e.w}. ${fresh
        ? `Si inserisce in testa a L_F, Adj_F[${e.u}] e Adj_F[${e.v}], e selected diventa TRUE.`
        : 'Il suo campo selected vale già TRUE, quindi non si inserisce niente.'}`,
    });
  }
  // la visita di (V,F), che numera progressivamente le componenti
  comp = {};
  for (const s of VERTICES) {
    if (comp[s]) continue;
    comp[s] = ++q;
    const stack = [s];
    while (stack.length) {
      const x = stack.pop();
      for (const id of adjF[x]) {
        const e = EDGES[id - 1], y = e.u === x ? e.v : e.u;
        if (!comp[y]) { comp[y] = q; stack.push(y); }
      }
    }
  }
  emit({ stage: 'componenti', note: `La visita di (V,F) trova ${q} componenti, e riempie l'array comp. Il grafo contratto ha i vertici da 1 a ${q}.` });
  for (const e of EDGES) {
    const x = comp[e.u], y = comp[e.v];
    (x === y ? dropped : kept).push(e.id);
    emit({
      stage: 'contrazione', cur: e.id,
      note: `Arco e${e.id}: comp[${e.u}] = ${x} e comp[${e.v}] = ${y}. ${x === y ? 'I due valori sono uguali, quindi l\'arco viene eliminato.' : `I due valori sono diversi, quindi una copia di e${e.id} collega ${x} e ${y} in G', con lo stesso peso e lo stesso ID.`}`,
    });
  }
  frames[frames.length - 1].note += ` La procedura restituisce G' e F.`;
  return { frames, adj };
}

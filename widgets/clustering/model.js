// k-clustering a separazione massima con l'algoritmo di Kruskal, senza grafica. Lo script che genera le
// figure TikZ del PDF usa gli stessi punti e le stesse funzioni, così le due versioni mostrano gli stessi
// cluster e gli stessi numeri.

// i punti sono in centimetri, con l'asse y verso l'alto come in TikZ; la distanza è quella euclidea
export const POINTS = [
  [0, 4.3], [0.95, 4.85], [0.75, 3.25],
  [4.8, 5.2], [6.2, 6.2], [6.1, 4],
  [4, 1.2], [6.5, 0], [9.3, 1],
].map(([x, y], i) => ({ i, x, y }));

export const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

// gli archi del grafo completo, in ordine non decrescente di distanza
export function sortedEdges(pts) {
  const edges = [];
  for (const p of pts) for (const q of pts) if (p.i < q.i) edges.push({ p: p.i, q: q.i, w: dist(p, q) });
  return edges.sort((e, f) => e.w - f.w || e.p - f.p || e.q - f.q);
}

// un clustering è una lista di cluster, ognuno con gli indici dei suoi punti; la separazione è la distanza
// minima tra due punti di cluster diversi, quindi il primo arco (in ordine) con gli estremi in due cluster
export function separation(edges, clusters) {
  const of = new Map(clusters.flatMap((C, c) => C.map((i) => [i, c])));
  return edges.find((e) => of.get(e.p) !== of.get(e.q)) ?? null;
}

// l'esecuzione dell'algoritmo: un fotogramma all'inizio, uno per ogni arco esaminato e uno alla fine.
//   clusters  i cluster, picked e dropped il numero d'ordine degli archi che hanno unito due cluster e di
//             quelli scartati, cur il numero d'ordine dell'arco appena esaminato (o -1)
// next è il primo arco non esaminato, di peso d*, e sep l'arco che realizza la separazione
export function run(pts, k) {
  const edges = sortedEdges(pts), frames = [];
  let clusters = pts.map((p) => [p.i]);
  const picked = [], dropped = [];
  const emit = (f) => frames.push({ clusters: clusters.map((C) => [...C]), picked: [...picked], dropped: [...dropped], cur: -1, ...f });
  emit({ type: 'start' });
  let n = 0;
  for (; clusters.length > k; n++) {
    const e = edges[n];
    const A = clusters.find((C) => C.includes(e.p)), B = clusters.find((C) => C.includes(e.q));
    if (A === B) {
      dropped.push(n);
      emit({ type: 'drop', cur: n, A });
    } else {
      picked.push(n);
      clusters = clusters.filter((C) => C !== B).map((C) => (C === A ? [...A, ...B].sort((x, y) => x - y) : C));
      emit({ type: 'merge', cur: n, A, B });
    }
  }
  emit({ type: 'end' });
  return { edges, frames, clusters, examined: n, next: edges[n], sep: separation(edges, clusters) };
}

// il contorno di un cluster: l'inviluppo convesso dei suoi punti allargato di r, come lista di archi di
// circonferenza { x, y, a0, a1 } (centro e angoli in gradi, in senso antiorario) uniti da segmenti
export function outline(ps, r) {
  const s = [...ps].sort((p, q) => p.x - q.x || p.y - q.y);
  if (s.length === 1) return { circle: { x: s[0].x, y: s[0].y, r } };
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list) => list.reduce((H, p) => {
    while (H.length > 1 && cross(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop();
    return [...H, p];
  }, []);
  const hull = [...half(s).slice(0, -1), ...half([...s].reverse()).slice(0, -1)];
  const angle = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI - 90; // la normale esterna di a -> b
  const arcs = hull.map((p, j) => {
    const a0 = angle(hull[(j + hull.length - 1) % hull.length], p);
    let a1 = angle(p, hull[(j + 1) % hull.length]);
    while (a1 < a0) a1 += 360;
    return { x: p.x, y: p.y, a0, a1 };
  });
  return { arcs, r };
}

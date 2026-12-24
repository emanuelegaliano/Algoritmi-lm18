// Grafi pesati non orientati e algoritmi per il minimum spanning tree, senza grafica. Ogni funzione
// run...() restituisce i fotogrammi che il widget mostra uno alla volta: ogni fotogramma contiene una
// copia dei colori degli archi, quindi disegnarlo non dipende dai fotogrammi precedenti. Lo script che
// genera le figure TikZ del PDF usa le stesse funzioni e le stesse coordinate, così le due versioni
// mostrano gli stessi grafi e gli stessi passi.
//
// Un fotogramma ha i campi:
//   colors  l'arco (chiave 'a-b') -> 'blu' o 'rosso'; gli archi non colorati non ci sono
//   cut     i vertici di un lato del taglio del passo corrente, oppure null
//   focus   le chiavi degli archi del taglio o del ciclo del passo corrente, messi in evidenza
//   chosen  le chiavi degli archi scelti dal passo e non ancora colorati
//   hlv     i vertici in evidenza, marks i punti { key, at } con cui un albero blu seleziona un arco
//   note    la spiegazione del passo, eq una formula KaTeX (o null)
// e, per Kruskal e Prim, lo stato della lista ordinata (kruskal) o della coda con priorità (prim).

// le coordinate dei vertici sono in centimetri, con l'asse y verso l'alto come in TikZ
export const GRAPHS = {
  // il grafo della ricerca esaustiva e dell'esempio del processo di colorazione
  quattro: {
    nodes: { a: [0, 0], b: [1.4, -0.95], c: [2.8, 0], d: [1.4, 0.95] },
    edges: [['a', 'b', 1], ['a', 'd', 4], ['b', 'c', 5], ['b', 'd', 3], ['c', 'd', 6]],
  },
  // il grafo degli esempi degli algoritmi di Borůvka, Kruskal e Prim
  sette: {
    nodes: { a: [2, 3], b: [0, 2.2], c: [4, 2.2], d: [2, 1.2], e: [0.3, 0], f: [3.7, 0], g: [2, -0.9] },
    edges: [
      ['a', 'b', 8], ['a', 'c', 5], ['b', 'c', 10], ['b', 'd', 2], ['c', 'd', 3], ['b', 'e', 18],
      ['c', 'f', 16], ['d', 'e', 12], ['d', 'f', 30], ['d', 'g', 14], ['e', 'g', 4], ['f', 'g', 26],
    ],
  },
  // il grafo degli esempi sulla segnatura (widget segnatura)
  sei: {
    nodes: { a: [0.8, 2.4], b: [2.7, 2.4], c: [1.75, 1.35], d: [3.5, 0.5], e: [1.75, 0], f: [0, 0.5] },
    edges: [['a', 'b', 1], ['d', 'e', 2], ['a', 'c', 3], ['b', 'c', 4], ['b', 'd', 6], ['e', 'f', 8], ['a', 'f', 10]],
  },
};

// un arco ha gli estremi in ordine alfabetico: la chiave 'a-b' e il nome '(a,b)' non dipendono dal verso
export const keyOf = (u, v) => (u < v ? `${u}-${v}` : `${v}-${u}`);
const nameOf = (u, v) => `(${keyOf(u, v).replace('-', ',')})`;

export function graph(name) {
  const def = GRAPHS[name] ?? GRAPHS.quattro;
  const nodes = Object.entries(def.nodes).map(([id, [x, y]]) => ({ id, x, y }));
  const edges = def.edges.map(([p, q, w]) => {
    const [u, v] = p < q ? [p, q] : [q, p];
    return { u, v, w, key: `${u}-${v}`, name: `(${u},${v})` };
  });
  const byKey = new Map(edges.map((e) => [e.key, e]));
  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) { adj.get(e.u).push({ v: e.v, e }); adj.get(e.v).push({ v: e.u, e }); }
  return { name: def === GRAPHS[name] ? name : 'quattro', nodes, edges, byKey, adj, ids: nodes.map((n) => n.id).sort() };
}

// l'ordine totale sugli archi: prima il peso, poi, tra archi dello stesso peso, l'ordine lessicografico
export const cmp = (e, f) => e.w - f.w || (e.key < f.key ? -1 : e.key > f.key ? 1 : 0);
const minEdge = (es) => es.reduce((m, e) => (cmp(e, m) < 0 ? e : m));
const maxEdge = (es) => es.reduce((m, e) => (cmp(e, m) > 0 ? e : m));

// elenchi per le spiegazioni: «a, b e c», e un insieme di vertici come {a, b, c}
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);
const weighted = (es) => and(es.map((e) => `${e.name} di peso ${e.w}`));
export const setName = (vs) => `{${vs.join(', ')}}`;
const setTex = (vs) => `\\{${vs.join(', ')}\\}`;

// gli alberi blu: le componenti connesse del grafo con tutti i vertici e i soli archi blu, nell'ordine
// del primo vertice di ciascuna; i vertici di ogni albero sono in ordine alfabetico
export function blueTrees(g, colors) {
  const seen = new Set(), trees = [];
  for (const id of g.ids) {
    if (seen.has(id)) continue;
    const tree = [], stack = [id];
    seen.add(id);
    while (stack.length) {
      const x = stack.pop();
      tree.push(x);
      for (const { v, e } of g.adj.get(x)) if (colors[e.key] === 'blu' && !seen.has(v)) { seen.add(v); stack.push(v); }
    }
    trees.push(tree.sort());
  }
  return trees;
}

// gli archi che attraversano il taglio con un lato V1
export const crossing = (g, V1) => {
  const inV1 = new Set(V1);
  return g.edges.filter((e) => inV1.has(e.u) !== inV1.has(e.v));
};

// il cammino (come lista di archi) da u a v che usa soltanto archi blu, oppure null
function bluePath(g, colors, u, v) {
  const prev = new Map([[u, null]]), queue = [u];
  while (queue.length) {
    const x = queue.shift();
    if (x === v) break;
    for (const { v: y, e } of g.adj.get(x)) if (colors[e.key] === 'blu' && !prev.has(y)) { prev.set(y, e); queue.push(y); }
  }
  if (!prev.has(v)) return null;
  const path = [];
  for (let x = v; x !== u;) { const e = prev.get(x); path.push(e); x = e.u === x ? e.v : e.u; }
  return path;
}

export const weight = (g, colors) => g.edges.filter((e) => colors[e.key] === 'blu').reduce((s, e) => s + e.w, 0);
const sumTex = (g, colors) => {
  const ws = g.edges.filter((e) => colors[e.key] === 'blu').map((e) => e.w);
  return `w(T) = ${ws.join(' + ')} = ${ws.reduce((s, w) => s + w, 0)}`;
};

function frameMaker(frames, colors, extra = () => ({})) {
  return (f) => frames.push({
    colors: { ...colors }, cut: null, focus: [], chosen: [], hlv: [], marks: [], eq: null, ...extra(), ...f,
  });
}

// ===================================================== processo di colorazione

// i passi si scrivono come 'blu a c' (il lato del taglio che contiene a e c) e 'rosso d b c'
// (il ciclo semplice ⟨d, b, c, d⟩, che passa per d, b e c e torna in d)
export function parseStep(raw) {
  const parts = String(raw).trim().toLowerCase().split(/\s+/);
  if (parts[0] === 'blu' && parts.length >= 2) return { type: 'blu', vs: parts.slice(1) };
  if (parts[0] === 'rosso' && parts.length >= 4) return { type: 'rosso', vs: parts.slice(1) };
  return null;
}

// il passo blu sul taglio (V1, V \ V1): restituisce l'arco da colorare, oppure il motivo per cui il passo
// non si può applicare
export function blueStep(g, colors, V1) {
  if (!V1.length || V1.some((x) => !g.adj.has(x)) || new Set(V1).size !== V1.length) return { ok: false, reason: 'il lato scelto non è un insieme di vertici del grafo' };
  if (V1.length === g.ids.length) return { ok: false, reason: 'un taglio deve lasciare almeno un vertice dall\'altro lato' };
  const cross = crossing(g, V1);
  const blue = cross.find((e) => colors[e.key] === 'blu');
  if (blue) return { ok: false, cross, reason: `il taglio è attraversato dall'arco blu ${blue.name}` };
  const free = cross.filter((e) => !colors[e.key]);
  if (!free.length) return { ok: false, cross, reason: 'nessun arco non colorato attraversa il taglio' };
  return { ok: true, cross, free, edge: minEdge(free) };
}

// gli archi del ciclo che passa per i vertici vs, oppure il motivo per cui vs non è un ciclo semplice
export function cycleEdges(g, vs) {
  if (vs.length < 3 || new Set(vs).size !== vs.length) return { ok: false, reason: 'un ciclo semplice ha almeno tre vertici, tutti diversi' };
  const edges = [];
  for (let i = 0; i < vs.length; i++) {
    const x = vs[i], y = vs[(i + 1) % vs.length], e = g.byKey.get(keyOf(x, y));
    if (!e) return { ok: false, reason: `${nameOf(x, y)} non è un arco del grafo` };
    edges.push(e);
  }
  return { ok: true, edges };
}

// i vertici, in ordine, del ciclo semplice formato dagli archi con le chiavi keys
export function cycleFromKeys(g, keys) {
  const es = [...new Set(keys)].map((k) => g.byKey.get(k)).filter(Boolean);
  if (es.length < 3) return { ok: false, reason: 'un ciclo semplice ha almeno tre archi' };
  const deg = new Map();
  for (const e of es) for (const x of [e.u, e.v]) deg.set(x, (deg.get(x) ?? 0) + 1);
  if ([...deg.values()].some((d) => d !== 2)) return { ok: false, reason: 'gli archi scelti non formano un ciclo semplice' };
  const start = [...deg.keys()].sort()[0], vs = [start], used = new Set();
  for (let x = start; ;) {
    const e = es.find((f) => !used.has(f.key) && (f.u === x || f.v === x));
    if (!e) break;
    used.add(e.key);
    x = e.u === x ? e.v : e.u;
    if (x === start) break;
    vs.push(x);
  }
  if (used.size !== es.length) return { ok: false, reason: 'gli archi scelti non formano un unico ciclo' };
  return { ok: true, vs };
}

// il passo rosso sul ciclo che passa per i vertici vs
export function redStep(g, colors, vs) {
  const c = cycleEdges(g, vs);
  if (!c.ok) return c;
  const red = c.edges.find((e) => colors[e.key] === 'rosso');
  if (red) return { ok: false, edges: c.edges, reason: `il ciclo contiene l'arco rosso ${red.name}` };
  const free = c.edges.filter((e) => !colors[e.key]);
  if (!free.length) return { ok: false, edges: c.edges, reason: 'il ciclo non contiene archi non colorati' };
  return { ok: true, edges: c.edges, free, edge: maxEdge(free) };
}

const doneNote = (g, colors) => (g.edges.every((e) => colors[e.key])
  ? ` Tutti gli archi sono colorati: gli archi blu formano un minimum spanning tree, di peso ${weight(g, colors)}.` : '');

export function runColoring(g, steps = []) {
  const colors = {}, frames = [], opStart = [];
  const emit = frameMaker(frames, colors);
  emit({ note: 'All\'inizio nessun arco è colorato.' });
  for (const raw of steps) {
    const st = parseStep(raw);
    if (!st) continue;
    opStart.push(frames.length);
    if (st.type === 'blu') {
      const V1 = [...st.vs].sort(), V2 = g.ids.filter((x) => !V1.includes(x));
      const cutName = `(${setName(V1)}, ${setName(V2)})`, eq = `\\text{taglio } (${setTex(V1)}, ${setTex(V2)})`;
      const r = blueStep(g, colors, V1);
      const focus = (r.cross ?? []).map((e) => e.key);
      if (!r.ok) { emit({ cut: V1, focus, eq, note: `Passo blu sul taglio ${cutName}: ${r.reason}, quindi il passo non si può applicare.` }); continue; }
      const red = r.cross.filter((e) => colors[e.key] === 'rosso');
      const ignored = red.length === 1 ? ` L'arco ${red[0].name} è già rosso e si ignora.`
        : red.length ? ` Gli archi ${and(red.map((e) => e.name))} sono già rossi e si ignorano.` : '';
      const pick = r.free.length > 1 ? ` Tra gli archi non colorati che lo attraversano, ${weighted(r.free)}, il più leggero è ${r.edge.name}.`
        : ` L'unico arco non colorato che lo attraversa è ${weighted(r.free)}.`;
      emit({ cut: V1, focus, chosen: [r.edge.key], eq, note: `Passo blu sul taglio ${cutName}, che non è attraversato da archi blu.${ignored}${pick}` });
      colors[r.edge.key] = 'blu';
      emit({ cut: V1, focus, eq, note: `L'arco ${r.edge.name} si colora di blu.${doneNote(g, colors)}` });
    } else {
      const vs = st.vs, closed = [...vs, vs[0]].join(', ');
      const cycName = `⟨${closed}⟩`, eq = `\\text{ciclo } \\langle ${closed} \\rangle`;
      const r = redStep(g, colors, vs);
      const focus = (r.edges ?? []).map((e) => e.key);
      if (!r.ok) { emit({ focus, eq, note: `Passo rosso sul ciclo ${cycName}: ${r.reason}, quindi il passo non si può applicare.` }); continue; }
      const blue = r.edges.filter((e) => colors[e.key] === 'blu');
      const ignored = blue.length === 1 ? ` L'arco ${blue[0].name} è già blu e si ignora.`
        : blue.length ? ` Gli archi ${and(blue.map((e) => e.name))} sono già blu e si ignorano.` : '';
      const pick = r.free.length > 1 ? ` Tra i suoi archi non colorati, ${weighted(r.free)}, il più pesante è ${r.edge.name}.`
        : ` L'unico arco non colorato del ciclo è ${weighted(r.free)}.`;
      emit({ focus, chosen: [r.edge.key], eq, note: `Passo rosso sul ciclo ${cycName}, che non contiene archi rossi.${ignored}${pick}` });
      colors[r.edge.key] = 'rosso';
      emit({ focus, eq, note: `L'arco ${r.edge.name} si colora di rosso.${doneNote(g, colors)}` });
    }
  }
  return { frames, opStart, colors };
}

// ===================================================== Borůvka

export function runBoruvka(g) {
  const colors = {}, frames = [];
  const emit = frameMaker(frames, colors);
  const treesTex = () => `\\text{alberi blu: } ${blueTrees(g, colors).map(setTex).join('\\ ')}`;
  emit({ note: `All'inizio ogni vertice è un albero blu a sé: ci sono ${g.ids.length} alberi blu.`, eq: treesTex() });
  const phases = [];
  for (let phase = 1; blueTrees(g, colors).length > 1; phase++) {
    const sel = blueTrees(g, colors).map((T) => {
      const inT = new Set(T);
      const e = minEdge(g.edges.filter((f) => !colors[f.key] && inT.has(f.u) !== inT.has(f.v)));
      return { T, e, at: inT.has(e.u) ? e.u : e.v };
    });
    const chosen = [...new Map(sel.map((s) => [s.e.key, s.e])).values()].sort(cmp);
    const marks = sel.map((s) => ({ key: s.e.key, at: s.at }));
    emit({ marks, chosen: chosen.map((e) => e.key), eq: treesTex(), note: `Fase ${phase}, selezione: ${and(sel.map((s) => `${setName(s.T)} seleziona ${s.e.name}`))}.` });
    for (const e of chosen) colors[e.key] = 'blu';
    const left = blueTrees(g, colors).length;
    phases.push({ sel, chosen, frame: frames.length });
    emit({
      eq: treesTex(),
      note: `Fase ${phase}, colorazione: ${chosen.length > 1 ? `gli archi selezionati, ${and(chosen.map((e) => e.name))}, si colorano` : `l'unico arco selezionato, ${chosen[0].name}, si colora`} di blu. ${left > 1 ? `Restano ${left} alberi blu.` : 'Resta un solo albero blu.'}`,
    });
  }
  const rest = g.edges.filter((e) => !colors[e.key]);
  for (const e of rest) colors[e.key] = 'rosso';
  emit({ eq: sumTex(g, colors), note: `Gli archi non ancora colorati, ${and(rest.map((e) => e.name))}, si colorano di rosso. Gli archi blu formano il minimum spanning tree, di peso ${weight(g, colors)}.` });
  return { frames, colors, phases };
}

// ===================================================== Kruskal

export function runKruskal(g) {
  const colors = {}, frames = [];
  const order = [...g.edges].sort(cmp).map((e) => e.key);
  let cur = -1;
  const emit = frameMaker(frames, colors, () => ({ kruskal: { order, cur } }));
  const treesTex = () => `\\text{alberi blu: } ${blueTrees(g, colors).map(setTex).join('\\ ')}`;
  emit({ note: 'Gli archi si esaminano in ordine non decrescente di peso. All\'inizio ogni vertice è un albero blu a sé.', eq: treesTex() });
  order.forEach((k, i) => {
    const e = g.byKey.get(k), trees = blueTrees(g, colors);
    const tu = trees.find((T) => T.includes(e.u)), tv = trees.find((T) => T.includes(e.v));
    cur = i;
    if (tu === tv) {
      // l'arco chiude un ciclo con il cammino blu tra i suoi estremi: è un passo rosso su quel ciclo
      const focus = [...bluePath(g, colors, e.u, e.v).map((f) => f.key), k];
      colors[k] = 'rosso';
      emit({ focus, eq: treesTex(), note: `${e.name}, di peso ${e.w}: gli estremi stanno nello stesso albero blu, ${setName(tu)}. L'arco chiude un ciclo con archi blu e si colora di rosso.` });
    } else {
      // l'arco attraversa il taglio individuato dall'albero blu di u: è un passo blu su quel taglio
      const focus = crossing(g, tu).map((f) => f.key);
      colors[k] = 'blu';
      emit({ cut: tu, focus, eq: treesTex(), note: `${e.name}, di peso ${e.w}: gli estremi stanno in due alberi blu diversi, ${setName(tu)} e ${setName(tv)}. L'arco si colora di blu e i due alberi diventano uno solo.` });
    }
  });
  frames[frames.length - 1].note += ` Gli archi blu formano il minimum spanning tree, di peso ${weight(g, colors)}.`;
  return { frames, colors, order };
}

// ===================================================== Prim

export function runPrim(g, s = g.ids[0]) {
  if (!g.adj.has(s)) s = g.ids[0];
  const colors = {}, frames = [];
  const k = {}, pred = {}, hist = {}, pos = {}, Q = new Set(g.ids);
  for (const v of g.ids) { k[v] = Infinity; pred[v] = null; hist[v] = { keys: [Infinity], preds: [null] }; }
  k[s] = 0; hist[s] = { keys: [0], preds: [null] };
  let count = 0;
  const byKey = (x, y) => k[x] - k[y] || (x < y ? -1 : 1);
  const snapshot = (changed = []) => ({
    s, changed,
    rows: g.ids.map((v) => ({ v, keys: [...hist[v].keys], preds: [...hist[v].preds], pos: pos[v] ?? null, inQ: Q.has(v) })),
  });
  // gli archi (pred[v], v) dei vertici v ancora in Q con una chiave finita: il prossimo arco blu è uno di questi
  const light = () => g.ids.filter((v) => Q.has(v) && pred[v]).map((v) => keyOf(pred[v], v));
  const emit = frameMaker(frames, colors);
  const fmt = (x) => (x === Infinity ? '+∞' : String(x));
  const qTex = () => `Q = \\{${[...Q].sort(byKey).map((v) => `${v}{:}\\,${k[v] === Infinity ? '+\\infty' : k[v]}`).join(',\\ ')}\\}`;
  emit({ hlv: [s], prim: snapshot([s]), eq: qTex(), note: `Inizializzazione: k[${s}] = 0, e per ogni altro vertice v si ha k[v] = +∞ e pred[v] = NIL. La coda Q contiene tutti i vertici.` });
  while (Q.size) {
    const u = [...Q].sort(byKey)[0];
    Q.delete(u);
    pos[u] = ++count;
    const ek = pred[u] ? keyOf(pred[u], u) : null;
    if (ek) colors[ek] = 'blu';
    emit({
      hlv: [u], prim: snapshot(), eq: `\\ExtractMin(Q) = ${u}`,
      note: ek ? `Extract-Min estrae ${u}, con chiave ${k[u]}: l'arco ${g.byKey.get(ek).name} collega ${u} all'albero blu che contiene ${s}, e si colora di blu.`
        : `Extract-Min estrae ${u}, con chiave 0. Per ora l'albero blu che contiene ${u} ha soltanto il vertice ${u}.`,
    });
    const upd = [];
    for (const { v, e } of g.adj.get(u)) {
      if (Q.has(v) && e.w < k[v]) {
        upd.push({ v, from: k[v], to: e.w });
        k[v] = e.w; pred[v] = u;
        hist[v].keys.push(e.w); hist[v].preds.push(u);
      }
    }
    if (upd.length) {
      emit({
        hlv: [u, ...upd.map((x) => x.v)], focus: light(), prim: snapshot(upd.map((x) => x.v)), eq: qTex(),
        note: `Decrease-Key sui vicini di ${u} ancora in Q. ${upd.map((x) => `La chiave di ${x.v} passa da ${fmt(x.from)} a ${x.to}, con pred[${x.v}] = ${u}.`).join(' ')}`,
      });
    } else if (Q.size) {
      const last = frames[frames.length - 1];
      last.note += ` Nessuna chiave cambia: per ogni vicino v di ${u} ancora in Q, il peso di (${u},v) non è minore di k[v].`;
      last.focus = light();
    }
  }
  // come nell'algoritmo di Borůvka, alla fine gli archi non ancora colorati diventano rossi
  const rest = g.edges.filter((e) => !colors[e.key]);
  for (const e of rest) colors[e.key] = 'rosso';
  emit({
    prim: snapshot(), eq: sumTex(g, colors),
    note: `La coda è vuota. Gli archi non ancora colorati, ${and(rest.map((e) => e.name))}, si colorano di rosso, e gli archi (pred[v], v) formano il minimum spanning tree, di peso ${weight(g, colors)}.`,
  });
  return { frames, colors, pos, hist };
}

// tutti gli spanning tree, come liste di chiavi (per la ricerca esaustiva, sui grafi piccoli)
export function spanningTrees(g) {
  const n = g.ids.length, out = [];
  const pick = (i, chosen) => {
    if (chosen.length === n - 1) {
      const colors = Object.fromEntries(chosen.map((e) => [e.key, 'blu']));
      if (blueTrees(g, colors).length === 1) out.push(chosen.map((e) => e.key));
      return;
    }
    if (i === g.edges.length) return;
    pick(i + 1, [...chosen, g.edges[i]]);
    pick(i + 1, chosen);
  };
  pick(0, []);
  return out;
}

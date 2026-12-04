// Splay top-down, senza grafica: lo usano il widget e lo script che genera le figure TikZ del PDF.
//
// Un albero è { k, l, r }, oppure { k, m } quando sotto il nodo c'è un unico sottoalbero m disegnato
// dritto sotto di lui. Una stringa è un sottoalbero disegnato come triangolo (A, B, C), e
// { big: 'L' | 'R', tree } è uno dei due alberi laterali disegnato come un triangolo grande, con tree
// appeso al suo massimo (L) o al suo minimo (R).

export const T = (k, l = null, r = null) => ({ k, l, r });
const M = (k, m) => ({ k, m });
const BIG = (big, tree = null) => ({ big, tree });

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const copy = (t) => t && (typeof t === 'string' ? t
  : t.big ? { big: t.big, tree: copy(t.tree) }
    : t.m !== undefined ? { k: t.k, m: copy(t.m) } : { k: t.k, l: copy(t.l), r: copy(t.r) });

// ------------------------------------------------------------------ i casi generici

const P = (L, Tp, R) => [L, Tp, R];

// per ogni caso: gli stati da mostrare uno alla volta, con la nota e gli archi da evidenziare
export const CASES = {
  zig: [
    { parts: P(BIG('L'), T('X', M('Y', 'A'), 'B'), BIG('R')), path: ['X', 'Y'],
      note: 'La ricerca prosegue a sinistra di X e il nodo cercato è Y, un solo livello più in basso: zig.' },
    { parts: P(BIG('L'), M('Y', 'A'), BIG('R', T('X', null, 'B'))),
      note: 'X passa in R, insieme al sottoalbero destro B, come figlio sinistro del minimo di R. Ora T′ ha radice Y.' },
  ],
  zigzig: [
    { parts: P(BIG('L'), T('X', T('Y', M('Z', 'A'), 'B'), 'C'), BIG('R')), path: ['X', 'Y', 'Z'],
      note: 'Il cammino scende due volte a sinistra, da X a Y e da Y a Z: zig-zig.' },
    { parts: P(BIG('L'), T('Y', M('Z', 'A'), T('X', 'B', 'C')), BIG('R')), rot: ['Y', 'X'],
      note: 'Prima si ruota Y con X: Y sale al posto di X, e B diventa il figlio sinistro di X.' },
    { parts: P(BIG('L'), M('Z', 'A'), BIG('R', T('Y', null, T('X', 'B', 'C')))),
      note: 'Poi Y passa in R, insieme al suo sottoalbero destro, come figlio sinistro del minimo di R. Ora T′ ha radice Z.' },
  ],
  zigzag: [
    { parts: P(BIG('L'), T('X', T('Y', 'A', M('Z', 'B')), 'C'), BIG('R')), path: ['X', 'Y', 'Z'],
      note: 'Il cammino scende a sinistra da X a Y, e poi a destra da Y a Z: zig-zag.' },
    { parts: P(BIG('L'), T('Y', 'A', M('Z', 'B')), BIG('R', T('X', null, 'C'))),
      note: 'X passa in R, insieme al sottoalbero C, come figlio sinistro del minimo di R.' },
    { parts: P(BIG('L', T('Y', 'A')), M('Z', 'B'), BIG('R', T('X', null, 'C'))),
      note: 'Y passa in L, insieme al sottoalbero A, come figlio destro del massimo di L. Ora T′ ha radice Z.' },
  ],
  'zigzag-simple': [
    { parts: P(BIG('L'), T('X', T('Y', 'A', M('Z', 'B')), 'C'), BIG('R')), path: ['X', 'Y', 'Z'],
      note: 'Il cammino scende a sinistra da X a Y, e poi a destra da Y a Z: zig-zag.' },
    { parts: P(BIG('L'), T('Y', 'A', M('Z', 'B')), BIG('R', T('X', null, 'C'))),
      note: 'Nella versione semplificata si sposta solo X in R, e T′ riparte da Y. Il passo successivo scende di nuovo di uno o due livelli a partire da Y.' },
  ],
  assembly: [
    { parts: P(BIG('L'), T('X', 'A', 'B'), BIG('R')),
      note: 'X è il nodo cercato ed è la radice di T′: resta da riassemblare i tre alberi.' },
    { parts: [T('X', BIG('L', 'A'), BIG('R', 'B'))],
      note: 'A diventa il figlio destro del massimo di L, B il figlio sinistro del minimo di R. Poi L e R diventano i sottoalberi di X.' },
  ],
};

// ------------------------------------------------------------------ lo Splay top-down su un albero vero

// l'albero iniziale, inserendo le chiavi nell'ordine dato in un normale albero binario di ricerca
export function build(keys) {
  let root = null;
  for (const k of keys) {
    if (!root) { root = T(k); continue; }
    for (let cur = root; ;) {
      const c = cmp(k, cur.k);
      if (!c) break;
      const side = c < 0 ? 'l' : 'r';
      if (!cur[side]) { cur[side] = T(k); break; }
      cur = cur[side];
    }
  }
  return root;
}

// le chiavi del cammino della ricerca binaria di key, fino all'ultimo nodo visitato
function searchPath(root, key) {
  const path = [];
  for (let cur = root; cur; cur = cmp(key, cur.k) < 0 ? cur.l : cur.r) {
    path.push(cur.k);
    if (!cmp(key, cur.k)) break;
  }
  return path;
}

const sideName = { l: 'sinistro', r: 'destro' };
const lt = (a, b) => (cmp(a, b) < 0 ? '<' : '>');

// Splay top-down di key, come nell'esempio: si scende di due livelli alla volta quando il cammino lo
// permette (zig-zig, oppure zig-zag semplificato), di uno solo quando manca un livello (zig), e alla fine
// si riassemblano L, T′ e R. Restituisce i fotogrammi da mostrare: { parts, side, path, hl, rot, note, kind }
export function run(keys, key) {
  let t = build(keys);
  let L = null, R = null, lmax = null, rmin = null;
  const side = new Map(); // chiave -> 'L' | 'R', per colorare i nodi passati in L e in R
  const frames = [];
  if (!t) return frames;
  const path = searchPath(t, key);
  const target = path[path.length - 1];
  const emit = (extra) => frames.push({ parts: [copy(L), copy(t), copy(R)], side: new Map(side), hl: target, path: [], rot: null, ...extra });

  const found = !cmp(key, target);
  emit({ path, kind: 'start', note: `La ricerca di ${key} percorre il cammino ${path.join(', ')} e si ferma su ${target}${found ? '' : ` (${key} non è nell'albero)`}. All'inizio L e R sono vuoti, e T′ è tutto l'albero.` });

  // sposta la radice di T′ in R (dir 'l') o in L (dir 'r'), con il sottoalbero opposto alla discesa
  const link = (dir) => {
    const x = t, next = x[dir];
    x[dir] = null;
    const to = dir === 'l' ? 'R' : 'L';
    let where;
    if (dir === 'l') {
      where = R ? `, come figlio sinistro del minimo di R (${rmin.k})` : ' e diventa la radice di R, che era vuoto';
      if (R) rmin.l = x; else R = x;
      rmin = x;
    } else {
      where = L ? `, come figlio destro del massimo di L (${lmax.k})` : ' e diventa la radice di L, che era vuoto';
      if (L) lmax.r = x; else L = x;
      lmax = x;
    }
    for (const k of [x.k, ...keysOf(dir === 'l' ? x.r : x.l)]) side.set(k, to);
    t = next;
    return `${x.k} passa in ${to} con il suo sottoalbero ${sideName[dir === 'l' ? 'r' : 'l']}${where}`;
  };

  for (;;) {
    const rest = path.slice(path.indexOf(t.k));
    if (rest.length === 1) break;
    const d1 = cmp(key, t.k) < 0 ? 'l' : 'r';
    const c = t[d1];
    if (rest.length === 2) {
      const from = t.k;
      const what = link(d1);
      emit({ kind: 'zig', path: rest.slice(1), note: `Da ${from} manca un solo livello per arrivare a ${target}: zig. ${what}.` });
      continue;
    }
    const d2 = cmp(key, c.k) < 0 ? 'l' : 'r';
    const why = `${key} ${lt(key, t.k)} ${t.k} e ${key} ${lt(key, c.k)} ${c.k}`;
    if (d1 === d2) {
      // zig-zig: prima la rotazione tra la radice di T′ e il figlio, poi il figlio passa in L o in R
      const top = t.k;
      t[d1] = c[d1 === 'l' ? 'r' : 'l'];
      c[d1 === 'l' ? 'r' : 'l'] = t;
      t = c;
      emit({ kind: 'zigzig-rot', path: rest.slice(1), rot: [c.k, top],
        note: `${why}: il cammino scende due volte a ${d1 === 'l' ? 'sinistra' : 'destra'}, quindi zig-zig. Prima si ruota ${c.k} con ${top}.` });
      const what = link(d1);
      emit({ kind: 'zigzig', path: rest.slice(2), note: `Poi ${what}. T′ riparte da ${t.k}.` });
    } else {
      const what = link(d1);
      emit({ kind: 'zigzag', path: rest.slice(1),
        note: `${why}: il cammino cambia direzione, quindi zig-zag. Nella versione semplificata ${what}. T′ riparte da ${t.k}.` });
    }
  }

  // riassemblaggio: i sottoalberi di t si agganciano a L e a R, che diventano i figli di t
  const a = t.l, b = t.r;
  const parts = [];
  if (a) parts.push(L ? `${a.k} diventa il figlio destro del massimo di L (${lmax.k})` : `${a.k} resta il figlio sinistro di ${t.k}`);
  if (b) parts.push(R ? `${b.k} diventa il figlio sinistro del minimo di R (${rmin.k})` : `${b.k} resta il figlio destro di ${t.k}`);
  const close = L && R ? `Infine L e R diventano i sottoalberi di ${target}.`
    : L ? `Infine L diventa il sottoalbero sinistro di ${target}.`
      : R ? `Infine R diventa il sottoalbero destro di ${target}.` : '';
  if (L) { lmax.r = a; t.l = L; }
  if (R) { rmin.l = b; t.r = R; }
  const note = L || R ? `${target} è la radice di T′: riassemblaggio. ${parts.length ? `${parts.join(', e ')}. ` : ''}${close}`
    : `La ricerca si ferma sulla radice ${target}: L e R restano vuoti, e l'albero non cambia.`;
  frames.push({ parts: [copy(t)], side: new Map(side), hl: target, path: [], rot: null, kind: 'assembly', final: true, note });
  return frames;
}

const keysOf = (t) => (t ? [...keysOf(t.l), t.k, ...keysOf(t.r)] : []);

// ------------------------------------------------------------------ disposizione

// Posizioni in unità: x in colonne (una per chiave, in ordine da sinistra a destra) e y in livelli.
// parts sono i tre alberi L, T′ e R (oppure un solo albero, alla fine): restituisce gli elementi da
// disegnare { id, kind: 'node' | 'sub' | 'big' | 'corner' | 'head' | 'empty', x, y, label, side }
// e gli archi { a, b, cls }.
export const BIG_HW = 0.95, BIG_H = 1.15, HANG = 1.85, GAP = 1.3;
const HEADS = ['L', 'T′', 'R'];

export function layout(parts, { sideOf = () => null, path = [], rot = null } = {}) {
  const items = [], edges = [];
  const many = parts.length > 1;
  let x = 0;
  const onPath = new Set(path.slice(1).map((k, i) => `${path[i]}>${k}`));
  const edgeCls = (a, b) => (rot && ((a === rot[0] && b === rot[1]) || (a === rot[1] && b === rot[0])) ? 'rot'
    : onPath.has(`${a}>${b}`) ? 'path' : '');

  // part: il colore dei nodi che non hanno un colore proprio (quelli di L e R durante lo Splay)
  const visit = (t, y, parent, part) => {
    if (t == null) return;
    if (typeof t === 'string') {
      items.push({ id: `s-${t}`, kind: 'sub', label: t, x, y, side: part });
      if (parent) edges.push({ a: parent.id, b: `s-${t}`, cls: parent.link ? 'link' : '' });
      x += 1;
      return;
    }
    if (t.big) {
      const id = `big-${t.big}`, corner = `corner-${t.big}`;
      const tri = () => {
        const apex = x + 0.5;
        items.push({ id, kind: 'big', label: t.big, x: apex, y, side: t.big });
        items.push({ id: corner, kind: 'corner', x: apex + (t.big === 'L' ? BIG_HW : -BIG_HW), y: y + BIG_H });
        if (parent) edges.push({ a: parent.id, b: id, cls: '' });
        x += 2;
      };
      if (t.big === 'L') { tri(); visit(t.tree, y + HANG, { id: corner, link: true }, 'L'); }
      else { visit(t.tree, y + HANG, { id: corner, link: true }, 'R'); tri(); }
      return;
    }
    const id = `n-${t.k}`;
    const own = sideOf(t.k) ?? part;
    if (t.m !== undefined) {
      items.push({ id, kind: 'node', label: String(t.k), x, y, side: own, key: t.k });
      if (parent) edges.push({ a: parent.id, b: id, cls: parent.link ? 'link' : edgeCls(parent.key, t.k) });
      const save = x;
      visit(t.m, y + 1, { id, key: t.k }, own);
      x = save + 1;
      return;
    }
    visit(t.l, y + 1, { id, key: t.k }, part);
    items.push({ id, kind: 'node', label: String(t.k), x, y, side: own, key: t.k });
    if (parent) edges.push({ a: parent.id, b: id, cls: parent.link ? 'link' : edgeCls(parent.key, t.k) });
    x += 1;
    visit(t.r, y + 1, { id, key: t.k }, part);
  };

  parts.forEach((root, i) => {
    if (i) x += GAP;
    const start = x;
    const part = many ? ['L', 'T', 'R'][i] : null;
    if (root == null) {
      items.push({ id: `empty-${part}`, kind: 'empty', label: 'vuoto', x: x + 0.5, y: 0.2, side: part });
      x += 2;
    } else visit(root, 0, null, part === 'T' ? null : part);
    // un L o un R generico è già un triangolo con il suo nome: l'intestazione serve agli altri alberi
    if (many && !root?.big) items.push({ id: `head-${part}`, kind: 'head', label: HEADS[i], x: (start + x - 1) / 2, y: -0.85, side: part === 'T' ? null : part });
  });
  return { items, edges, width: x };
}

// quanto scende la figura sotto la riga delle radici, in livelli
export function depthOf(items) {
  return Math.max(0, ...items.map((it) => it.y + (it.kind === 'sub' ? 0.95 : it.kind === 'big' ? BIG_H : it.kind === 'empty' ? 0.2 : 0)));
}

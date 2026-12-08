// Gli arredi dell'edificio (dicembre 2026): pezzi del gruppo Alivar (Alivar, Mvsevm, Interno Italiano),
// scelti dai cataloghi ufficiali. Modulo puro: lo usano l'edificio (ingombri), la scena (modelli) e i test.
//
// I modelli 3D sono nostri, semplificati e «ispirati a» questi pezzi, con le misure dei cataloghi:
// i file 3D dei produttori sono riservati a progettisti, stampa e rivenditori registrati e nessuna
// condizione d'uso ne permette la pubblicazione su un sito di terzi. L'elenco con i marchi resta spento
// (data/sito.json → arredi.elenco) finché il gruppo Alivar non lo autorizza per iscritto.
// Misure in metri: l = larghezza (asse x del modello), p = profondità (asse z, il fronte guarda +z), h = altezza.

export const CATALOGO = {
  kubit: {
    nome: 'Kubit', genere: 'Credenza, art. CK1', designer: 'Giuseppe Bavuso', marchio: 'Alivar',
    url: 'https://www.alivar.com/portfolio/kubit/', misure: { l: 2.2, p: 0.51, h: 0.75 },
    finitura: 'laccato bianco RAL 9016, piano in marmo Calacatta, base in alluminio verniciato bianco',
    uso: 'Hall: banco di accoglienza', modello: 'kubit',
  },
  annika: {
    nome: 'Annika', genere: 'Sedia, art. SAN1', designer: 'Giuseppe Bavuso', marchio: 'Alivar',
    url: 'https://www.alivar.com/portfolio/annika/', misure: { l: 0.48, p: 0.6, h: 0.8 },
    finitura: 'tessuto bianco, gambe in alluminio verniciato bianco',
    uso: 'Hall: al banco e al tavolo; Incontri: le due sedute del talk', modello: 'annika',
  },
  radar: {
    nome: 'Radar XL', genere: 'Tavolo rotondo, art. TR150XL', designer: 'Giuseppe Bavuso', marchio: 'Alivar',
    url: 'https://www.alivar.com/portfolio/radar-xl/', misure: { l: 1.5, p: 1.5, h: 0.75 },
    finitura: 'piano in marmo Calacatta, base in ghisa bianca',
    uso: 'Hall: tavolo con i cataloghi', modello: 'radar',
  },
  boss120: {
    nome: 'Boss Pouf', genere: 'Pouf, cod. 9006B', designer: 'Bruno Rainaldi', marchio: 'Mvsevm',
    url: 'https://www.mvsevm.it/en/portfolio/boss-pouf/', misure: { l: 1.2, p: 1.2, h: 0.43 },
    finitura: 'tessuto bianco, base in tubolare d’acciaio verniciato nero',
    uso: 'Hall: seduta davanti alla copertina', modello: 'boss',
  },
  boss160: {
    nome: 'Boss Pouf', genere: 'Panca, cod. 9006A', designer: 'Bruno Rainaldi', marchio: 'Mvsevm',
    url: 'https://www.mvsevm.it/en/portfolio/boss-pouf/', misure: { l: 1.6, p: 0.6, h: 0.43 },
    finitura: 'tessuto bianco, base in tubolare d’acciaio verniciato nero',
    uso: 'Sale dei capitoli successivi: seduta al centro', modello: 'boss',
  },
  oriental: {
    nome: 'Oriental Bench', genere: 'Panca, art. POR150', designer: 'Giuseppe Bavuso', marchio: 'Alivar',
    url: 'https://www.alivar.com/portfolio/oriental-bench/', misure: { l: 1.5, p: 0.4, h: 0.39 },
    finitura: 'cuscino in tessuto bianco, base in frassino tinto rovere, puntali nichel nero',
    uso: 'Promenade: panche di sosta', modello: 'oriental',
  },
  lounge317: {
    nome: '317', genere: 'Chaise longue (1931/32)', designer: 'Ludwig Mies van der Rohe', marchio: 'Mvsevm',
    url: 'https://www.mvsevm.it/en/portfolio/lounge-chair-317/', misure: { l: 0.6, p: 1.78, h: 0.8 },
    finitura: 'tubolare d’acciaio cromato, cuscino in pelle bianca',
    uso: 'Capitolo I · Pittura nera: due sedute per guardare la prima opera', modello: 'lounge317',
  },
  vernissage: {
    nome: 'Vernissage', genere: 'Tavolo, cod. 9009C', designer: 'Bruno Rainaldi', marchio: 'Mvsevm',
    url: 'https://www.mvsevm.it/en/portfolio/vernissage/', misure: { l: 2.8, p: 1.2, h: 0.73 },
    finitura: 'piano laccato bianco da 6 cm, base in tubolare d’acciaio 35×35 verniciato nero',
    uso: 'Provini: tavolo da consultazione con le stampe', modello: 'vernissage',
  },
  meta: {
    nome: 'Meta', genere: 'Sedia impilabile', designer: 'Giulio Iacchetti', marchio: 'Interno Italiano',
    url: 'https://internoitaliano.com/negozio/arredo/meta/', misure: { l: 0.49, p: 0.45, h: 0.76 },
    finitura: 'alluminio verniciato antracite RAL 7016',
    uso: 'Incontri: le file per talk e inaugurazioni', modello: 'meta',
  },
  bloom: {
    nome: 'Bloom', genere: 'Tavolino, art. TB49', designer: 'Giuseppe Bavuso', marchio: 'Alivar',
    url: 'https://www.alivar.com/portfolio/bloom/', misure: { l: 0.35, p: 0.35, h: 0.48 },
    finitura: 'piano in pietra acrilica bianca, struttura in acciaio verniciato bianco RAL 9016',
    uso: 'Incontri: tavolini di servizio', modello: 'bloom',
  },
  board: {
    nome: 'Board', genere: 'Tavolo rettangolare, art. TBDR220', designer: 'Giuseppe Bavuso', marchio: 'Alivar',
    url: 'https://www.alivar.com/portfolio/board/', misure: { l: 2.2, p: 0.95, h: 0.73 },
    finitura: 'piano in marmo Calacatta, gambe in frassino tinto rovere',
    uso: 'Incontri: tavolo per l’inaugurazione', modello: 'board',
  },
};

/** Un arredo posato: ingombro a terra già ruotato (w lungo x, d lungo z), per collisioni e pianta. */
export function posa(id, x, z, ry = 0, area = '', extra = {}) {
  const c = CATALOGO[id];
  if (!c) throw Error(`Arredo sconosciuto: ${id}`);
  const giro = Math.abs(Math.sin(ry)) > 0.5;
  return { tipo: 'pezzo', pezzo: id, x, z, ry, area, w: giro ? c.misure.p : c.misure.l, d: giro ? c.misure.l : c.misure.p, h: c.misure.h, ...extra };
}

/** I pezzi presenti nell'edificio, uno per nome e marchio, nell'ordine di visita. */
export function elencoArredi(arredi) {
  const visti = new Map();
  // prima la hall, poi nell'ordine dell'edificio
  for (const a of [...arredi.filter(x => x.area === 'hall'), ...arredi.filter(x => x.area !== 'hall')]) {
    const c = CATALOGO[a.pezzo];
    if (c && !visti.has(c.url)) visti.set(c.url, { ...c, id: a.pezzo });
  }
  return [...visti.values()];
}

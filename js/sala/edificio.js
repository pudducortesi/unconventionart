// L'edificio delle sale (dicembre 2026). Progetto nuovo, non il vecchio palazzo:
//   hall d'ingresso alta e luminosa → promenade con lucernario in asse → sala del Capitolo I in fondo,
//   in asse con l'ingresso; ai lati della promenade le sale laterali (Provini, più raccolta e bassa;
//   le sale «in allestimento» chiuse da una soglia nera); a ovest della hall lo spazio Incontri.
// Tutto è calcolato dai dati: più capitoli = più sale laterali e promenade più lunga.
// Modulo puro (niente three.js, niente DOM): lo usano la scena, la pianta e i test.
// Coordinate in metri: x verso est, z verso l'ingresso (si entra guardando verso −z).
// Gli arredi sono pezzi del gruppo Alivar in scala vera (js/sala/arredi.js); l'ingombro entra nelle collisioni.
import { posa } from './arredi.js';

export const MISURE = {
  margine: 0.45,      // distanza minima del visitatore dai muri
  posa: 1.0,          // nelle sale con opere ci si ferma a 1 m dalla parete
  muro: 0.8,          // spessore delle soglie (il passaggio nero)
  porta: { w: 2.2, h: 3.0 },
  promenade: { w: 7, h: 6, passo: 15, profondita: 13 },
  hall: { w: 24, d: 16, h: 7 },
  incontri: { w: 12.2, d: 14, h: 5 },
};

const rect = (x0, x1, z0, z1) => ({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
export const contiene = (r, p, m = 0) => p.x >= r.x0 + m && p.x <= r.x1 - m && p.z >= r.z0 + m && p.z <= r.z1 - m;
export const centro = r => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });

/** Misura di una stampa: lato lungo `lato`, proporzioni vere della fotografia. */
export function misuraStampa(larghezza, altezza, lato) {
  const ar = (larghezza || 2) / (altezza || 3);
  return ar >= 1 ? { w: lato, h: lato / ar } : { w: lato * ar, h: lato };
}

/** Le pareti di una stanza in ordine di visita, partendo da quella a sinistra di chi entra.
 *  `lato` è il lato della porta: 'S' (si entra verso −z), 'E' (si entra verso −x), 'O' (verso +x). */
export function giroPareti(r, lato, porta, m = 0.8) {
  const s = [];
  const seg = (ax, az, bx, bz, nx, nz, nome) => s.push({ a: { x: ax, z: az }, b: { x: bx, z: bz }, n: { x: nx, z: nz }, nome, len: Math.hypot(bx - ax, bz - az) });
  const meta = porta.w / 2 + 1.1;
  if (lato === 'S') {
    seg(r.x0, r.z1 - m, r.x0, r.z0 + m, 1, 0, 'sinistra');
    seg(r.x0 + m, r.z0, r.x1 - m, r.z0, 0, 1, 'fondo');
    seg(r.x1, r.z0 + m, r.x1, r.z1 - m, -1, 0, 'destra');
    seg(r.x1 - m, r.z1, porta.c + meta, r.z1, 0, -1, 'ingresso-destra');
    seg(porta.c - meta, r.z1, r.x0 + m, r.z1, 0, -1, 'ingresso-sinistra');
  } else if (lato === 'O') { // porta sul muro ovest, si entra verso est
    seg(r.x0 + m, r.z0, r.x1 - m, r.z0, 0, 1, 'sinistra');
    seg(r.x1, r.z0 + m, r.x1, r.z1 - m, -1, 0, 'fondo');
    seg(r.x1 - m, r.z1, r.x0 + m, r.z1, 0, -1, 'destra');
  } else { // 'E': porta sul muro est, si entra verso ovest
    seg(r.x1 - m, r.z1, r.x0 + m, r.z1, 0, -1, 'sinistra');
    seg(r.x0, r.z1 - m, r.x0, r.z0 + m, 1, 0, 'fondo');
    seg(r.x0 + m, r.z0, r.x1 - m, r.z0, 0, 1, 'destra');
  }
  return s;
}

/** Distribuisce le opere lungo le pareti, in ordine, in proporzione alla lunghezza (resti maggiori).
 *  `fissi` impone il numero di opere su alcune pareti (per esempio una sola, in asse, sul fondo). */
export function appendi(pareti, ids, { lato, centro: cy, passoMinimo, righe = 1, interasse = 1, fissi = {}, opere = {} }) {
  const n = ids.length, posti = [];
  const conti = pareti.map(p => fissi[p.nome] ?? null);
  const restano = n - conti.reduce((a, c) => a + (c || 0), 0);
  const libere = pareti.map((p, i) => conti[i] === null ? i : -1).filter(i => i >= 0);
  const colonneDa = Math.ceil(restano / righe);
  const tot = libere.reduce((a, i) => a + pareti[i].len, 0) || 1;
  const quote = libere.map(i => colonneDa * pareti[i].len / tot);
  const base = quote.map(Math.floor);
  let resto = colonneDa - base.reduce((a, b) => a + b, 0);
  quote.map((q, k) => [q - base[k], k]).sort((a, b) => b[0] - a[0]).forEach(([, k]) => { if (resto > 0) { base[k]++; resto--; } });
  libere.forEach((i, k) => { conti[i] = base[k] * righe; });
  let i = 0;
  pareti.forEach((p, k) => {
    const quante = Math.min(conti[k], n - i);
    if (quante <= 0) return;
    const colonne = Math.ceil(quante / (fissi[p.nome] != null ? 1 : righe));
    const r = fissi[p.nome] != null ? 1 : righe;
    const ry = Math.atan2(p.n.x, p.n.z);
    for (let c = 0; c < colonne; c++) {
      const t = (c + 0.5) / colonne;
      const x = p.a.x + (p.b.x - p.a.x) * t, z = p.a.z + (p.b.z - p.a.z) * t;
      for (let rr = 0; rr < r && i < n; rr++) {
        const o = opere[ids[i]] || {};
        const mis = misuraStampa(o.larghezza, o.altezza, p.nome === 'fondo' && fissi.fondo === 1 ? lato * 1.2 : lato);
        // la stampa sola in asse è più grande: cresce verso l'alto, il bordo basso resta allineato alle altre
        const y = r === 1 ? cy + Math.max(0, mis.h - lato) / 2 : cy + ((r - 1) / 2 - rr) * interasse;
        posti.push({ x: x + p.n.x * 0.04, z: z + p.n.z * 0.04, y, ry, ...mis, opera: ids[i], parete: p.nome, n: p.n, passo: p.len / colonne });
        i++;
      }
    }
  });
  if (passoMinimo) for (const p of posti) p.stretto = p.passo < passoMinimo;
  return posti;
}

/** Il progetto completo dell'edificio a partire da data/sale.json. */
export function progettaEdificio(dati) {
  const { hall: H, promenade: P, incontri: I, porta, muro } = MISURE;
  const opere = dati.opere || {};
  const capitoli = (dati.capitoli || []).filter(c => c.opere?.length);
  const aree = [], muri = [], soglie = [], arredi = [], testi = [], lucernari = [], tinte = [], chiuse = [], passaggi = [];
  let posti = [];
  const area = a => { aree.push(a); return a; };

  // ---------- sale laterali: altri capitoli, Provini, poi quelle in allestimento ----------
  const laterali = [
    ...capitoli.slice(1).map(c => ({ tipo: 'capitolo', capitolo: c })),
    ...(dati.provini?.length ? [{ tipo: 'provini' }] : []),
    ...(dati.allestimento || []).map(a => ({ tipo: 'chiusa', ...a })),
  ];
  const file = Math.max(1, Math.ceil(laterali.length / 2));
  const L = 2 + file * P.passo;                      // lunghezza della promenade
  const px = P.w / 2;

  // ---------- hall ----------
  const hall = area({ id: 'hall', tipo: 'hall', nome: 'Hall', rect: rect(-H.w / 2, H.w / 2, 0, H.d), altezza: H.h, padre: null });
  const ingresso = { x: 0, z: H.d - 3.5, yaw: 0 };
  // facciata di vetro alle spalle, muri della hall; il muro di fondo si apre sulla promenade (in asse)
  muri.push({ a: { x: -H.w / 2, z: H.d }, b: { x: H.w / 2, z: H.d }, h: H.h, vetrata: true });
  muri.push({ a: { x: -H.w / 2, z: 0 }, b: { x: H.w / 2, z: 0 }, h: H.h, aperture: [{ da: -px, a: px, h: P.h }] });
  muri.push({ a: { x: H.w / 2, z: 0 }, b: { x: H.w / 2, z: H.d }, h: H.h });
  const incZ = { da: 5, a: 11 };
  muri.push({ a: { x: -H.w / 2, z: 0 }, b: { x: -H.w / 2, z: H.d }, h: H.h, aperture: [{ da: incZ.da, a: incZ.a, h: 3.6 }] });
  lucernari.push({ rect: rect(-5, 5, 4, 12), y: H.h });
  passaggi.push({ rect: rect(-px + 0.5, px - 0.5, -1, 1), tra: ['hall', 'promenade'] });

  // ---------- promenade ----------
  const prom = area({ id: 'promenade', tipo: 'promenade', nome: 'Promenade', rect: rect(-px, px, -L, 0), altezza: P.h, padre: 'hall', via: [{ x: 0, z: -1.2 }, { x: 0, z: 1.2 }] });
  lucernari.push({ rect: rect(-0.8, 0.8, -L + 0.6, -0.6), y: P.h });
  for (let r = 0; r < file - 1; r++) {
    const z = -2 - (r + 1) * P.passo + 0.5;
    // panche di sosta tra una porta e l'altra, contro i muri: il centro resta libero (4 m) e la vista in asse pure
    for (const s of [-1, 1]) arredi.push(posa('oriental', s * 2.65, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'promenade'));
  }

  // ---------- sala del Capitolo I, in fondo, in asse con l'ingresso ----------
  const salaRect = (c, larg, prof, z1) => rect(-larg / 2, larg / 2, z1 - prof, z1);
  if (capitoli[0]) {
    const c = capitoli[0], n = c.opere.length;
    const W = 16, D = Math.max(18, Math.ceil((n - 1) / 2.6) * 4 + 4);
    const z1 = -L - 1.6, r = salaRect(c, W, D, z1);
    const sala = area({ id: c.id, tipo: 'sala', nome: c.titolo, rect: r, altezza: 6.5, padre: 'promenade', capitolo: c,
      via: [{ x: 0, z: z1 - 1.4 }, { x: 0, z: -L + 1.2 }], entrata: { x: 0, z: z1 - 3.6, yaw: 0 } });
    passaggi.push({ rect: rect(-porta.w / 2 - 0.1, porta.w / 2 + 0.1, z1 - 1, -L + 1), tra: ['promenade', c.id] });
    // soglia nera: tutto il fondo della promenade, varco più alto delle porte laterali
    soglie.push({ x: 0, z: -L, ry: 0, w: P.w, h: P.h, porta: { w: 2.6, h: 3.4 }, profondita: 1.6, autore: c.autoreNome, serie: c.serie ? `${c.numero} · ${c.serie}` : `Capitolo ${c.numero}`, verso: c.id });
    muri.push({ a: { x: r.x0, z: z1 }, b: { x: r.x1, z: z1 }, h: sala.altezza, aperture: [{ da: -1.3, a: 1.3, h: 3.4 }] });
    muri.push({ a: { x: r.x0, z: r.z0 }, b: { x: r.x1, z: r.z0 }, h: sala.altezza });
    muri.push({ a: { x: r.x0, z: r.z0 }, b: { x: r.x0, z: r.z1 }, h: sala.altezza });
    muri.push({ a: { x: r.x1, z: r.z0 }, b: { x: r.x1, z: r.z1 }, h: sala.altezza });
    lucernari.push({ rect: rect(-1.1, 1.1, r.z0 + 1.5, r.z1 - 1.5), y: sala.altezza });
    const pareti = giroPareti(r, 'S', { c: 0, w: 2.6 }, 1.4);
    // la prima opera da sola sul fondo, in asse; poi a destra, la parete d'ingresso, a sinistra
    const ordine = ['fondo', 'destra', 'ingresso-destra', 'ingresso-sinistra', 'sinistra'].map(k => pareti.find(p => p.nome === k));
    ordine[0] = { ...ordine[0], a: { x: -1, z: r.z0 }, b: { x: 1, z: r.z0 }, len: 2 };
    posti.push(...appendi(ordine, c.opere, { lato: 2.4, centro: 1.85, fissi: { fondo: 1 }, opere, passoMinimo: 3 }).map(p => ({ ...p, area: c.id })));
    // due chaise longue ai lati dell'asse, rivolte alla prima opera: basse (80 cm), la vista dalla hall resta libera
    for (const s of [-1, 1]) arredi.push(posa('lounge317', s * 3.4, (r.z0 + r.z1) / 2 + 1, Math.PI, c.id));
  }

  // ---------- sale laterali ----------
  laterali.forEach((s, i) => {
    const riga = Math.floor(i / 2), lato = i % 2 === 0 ? 1 : -1;
    const zTop = -2 - riga * P.passo, zc = zTop - P.profondita / 2;
    const id = s.tipo === 'capitolo' ? s.capitolo.id : s.tipo === 'provini' ? 'provini' : `chiusa-${s.id}`;
    const xMuro = lato * px, xStanza = lato * (px + muro);
    const largh = s.tipo === 'provini' ? 13 : 16;
    const r = rect(xStanza, xStanza + lato * largh, zTop - P.profondita, zTop);
    if (s.tipo === 'chiusa') {
      soglie.push({ x: xMuro, z: zc, ry: lato > 0 ? -Math.PI / 2 : Math.PI / 2, w: 4.6, h: 4.8, porta, autore: s.titolo, serie: 'In allestimento', chiusa: true, verso: id });
      chiuse.push({ id, nome: s.titolo, rect: r });
      return;
    }
    const nome = s.tipo === 'provini' ? 'Provini' : s.capitolo.titolo;
    const altezza = s.tipo === 'provini' ? 4.2 : 5.5;
    const dentroPorta = { x: xStanza + lato * 1.4, z: zc };
    const a = area({ id, tipo: s.tipo === 'provini' ? 'provini' : 'sala', nome, rect: r, altezza, padre: 'promenade', capitolo: s.capitolo || null,
      via: [dentroPorta, { x: xMuro - lato * 1.2, z: zc }], entrata: { x: xStanza + lato * 4, z: zc, yaw: lato > 0 ? -Math.PI / 2 : Math.PI / 2 } });
    passaggi.push({ rect: rect(xMuro - lato * 1, xStanza + lato * 1, zc - porta.w / 2 + 0.25, zc + porta.w / 2 - 0.25), tra: ['promenade', id] });
    const autore = s.tipo === 'provini' ? 'Provini' : s.capitolo.autoreNome;
    const serie = s.tipo === 'provini' ? `${dati.provini.length} fotografie` : (s.capitolo.serie ? `${s.capitolo.numero} · ${s.capitolo.serie}` : `Capitolo ${s.capitolo.numero}`);
    soglie.push({ x: xMuro, z: zc, ry: lato > 0 ? -Math.PI / 2 : Math.PI / 2, w: 4.6, h: 4.8, porta, profondita: muro, autore, serie, verso: id });
    muri.push({ a: { x: xStanza, z: r.z0 }, b: { x: xStanza, z: r.z1 }, h: altezza, aperture: [{ da: zc - porta.w / 2, a: zc + porta.w / 2, h: porta.h }] });
    const xFondo = lato > 0 ? r.x1 : r.x0;
    muri.push({ a: { x: xFondo, z: r.z0 }, b: { x: xFondo, z: r.z1 }, h: altezza });
    muri.push({ a: { x: r.x0, z: r.z0 }, b: { x: r.x1, z: r.z0 }, h: altezza });
    muri.push({ a: { x: r.x0, z: r.z1 }, b: { x: r.x1, z: r.z1 }, h: altezza });
    const pareti = giroPareti(r, lato > 0 ? 'O' : 'E', { c: zc, w: porta.w }, 0.8);
    if (s.tipo === 'provini') {
      // più raccolta e più bassa: un provino a parete, stampe piccole su due file come un foglio di contatti
      const ids = dati.provini, cap = pareti.reduce((t, p) => t + Math.floor(p.len / 0.95), 0);
      const righe = Math.min(3, Math.max(2, Math.ceil(ids.length / cap)));
      posti.push(...appendi(pareti, ids, { lato: 0.72, centro: 1.6, righe, interasse: 0.92, opere }).map(p => ({ ...p, area: id, piccola: true })));
      // la parete della porta, senza opere, prende la tinta della sala
      tinte.push({ x: xStanza + lato * 0.02, z: zc, ry: lato > 0 ? Math.PI / 2 : -Math.PI / 2, w: P.profondita, h: altezza, colore: '#e8ebe7', porta });
      testi.push({ tipo: 'parete', x: xStanza + lato * 0.04, z: zc + (lato > 0 ? -1 : 1) * (porta.w / 2 + 2.3), y: 1.75, ry: lato > 0 ? Math.PI / 2 : -Math.PI / 2, w: 2.6, h: 1.5,
        righe: [{ t: 'Provini', f: 'titolo' }, { t: `${ids.length} fotografie fuori dai capitoli` }, { t: '' }, { t: 'Fotografia', f: 'piccolo' }, { t: 'Riccardo Puddu Cortesi', f: 'nota' }, { t: 'Modella, trucco e body painting', f: 'piccolo' }, { t: 'Giulia Battistutta', f: 'nota' }] });
      // il tavolo da consultazione al centro, lungo l'asse della porta: le stampe sopra, si gira intorno
      arredi.push(posa('vernissage', (r.x0 + r.x1) / 2 + lato * 0.6, zc, 0, id, { stampe: 8 }));
    } else {
      posti.push(...appendi(pareti, s.capitolo.opere, { lato: 2, centro: 1.7, opere, passoMinimo: 3 }).map(p => ({ ...p, area: id })));
      arredi.push(posa('boss160', (r.x0 + r.x1) / 2, zc, 0, id));
    }
  });

  // ---------- hall: accoglienza, tavolo, copertina, nome dello spazio ----------
  const cop = dati.copertina && opere[dati.copertina] ? dati.copertina : null;
  if (cop) posti.unshift({ ...misuraStampa(opere[cop].larghezza, opere[cop].altezza, 3.9), x: -7.75, z: 0.04, y: 2.55, ry: 0, opera: cop, parete: 'hall', area: 'hall', copertina: true, n: { x: 0, z: 1 } });
  // accoglienza sotto il nome dello spazio: credenza bassa come banco, rivolta a chi entra, una sedia dietro
  arredi.push(posa('kubit', 9.0, 9.5, -Math.PI / 2, 'hall'));
  arredi.push(posa('annika', 10.25, 9.5, -Math.PI / 2, 'hall'));
  // tavolo rotondo con i cataloghi verso la vetrata, quattro sedie intorno; il passaggio verso gli Incontri resta libero
  const tavolo = { x: -6.5, z: 12.3 };
  arredi.push(posa('radar', tavolo.x, tavolo.z, 0, 'hall', { cataloghi: true }));
  for (const k of [0, 1, 2, 3]) {
    const t = Math.PI / 4 + k * Math.PI / 2, cx = tavolo.x + Math.sin(t) * 1.02, cz = tavolo.z + Math.cos(t) * 1.02;
    arredi.push({ ...posa('annika', cx, cz, t + Math.PI, 'hall'), w: 0.6, d: 0.6 });
  }
  // davanti alla copertina, un pouf quadrato: ci si siede da ogni lato
  arredi.push(posa('boss120', -7.75, 5.2, 0, 'hall'));
  testi.push({ tipo: 'nome', x: H.w / 2 - 0.03, z: 9.5, y: 4.4, ry: -Math.PI / 2, w: 9, h: 2.4, righe: [{ t: 'We are', f: 'sopra' }, { t: 'UnconventionArt', f: 'grande' }] });
  const elenco = aree.filter(a => a.tipo === 'sala' || a.tipo === 'provini').map(a => ({ t: a.capitolo ? `${a.capitolo.numero} · ${a.capitolo.serie || a.capitolo.autoreNome}` : a.nome }));
  testi.push({ tipo: 'indice', x: 7.75, z: 0.03, y: 2.3, ry: 0, w: 4.2, h: 3.2, scala: 1.9,
    righe: [{ t: 'Sale', f: 'titolo' }, ...elenco, ...chiuse.map(c => ({ t: `${c.nome} · in allestimento`, f: 'grigio' })), { t: 'Incontri ←', f: 'grigio' }] });

  // ---------- Incontri e inaugurazioni, a ovest della hall ----------
  const ir = rect(-H.w / 2 - muro - I.w, -H.w / 2 - muro, 1, 1 + I.d);
  const izc = (incZ.da + incZ.a) / 2;
  area({ id: 'incontri', tipo: 'incontri', nome: 'Incontri', rect: ir, altezza: I.h, padre: 'hall', via: [{ x: ir.x1 - 1.4, z: izc }, { x: -H.w / 2 + 1.2, z: izc }], entrata: { x: ir.x1 - 2.6, z: izc, yaw: Math.PI / 2 } });
  passaggi.push({ rect: rect(-H.w / 2 + 1, ir.x1 - 1, incZ.da + 0.4, incZ.a - 0.4), tra: ['hall', 'incontri'] });
  soglie.push({ x: -H.w / 2, z: izc, ry: Math.PI / 2, w: 8, h: 5.4, porta: { w: incZ.a - incZ.da, h: 3.6 }, profondita: muro, autore: 'Incontri', serie: 'Inaugurazioni e visite insieme', verso: 'incontri', sottile: true });
  muri.push({ a: { x: ir.x1, z: ir.z0 }, b: { x: ir.x1, z: ir.z1 }, h: I.h, aperture: [{ da: incZ.da, a: incZ.a, h: 3.6 }] });
  muri.push({ a: { x: ir.x0, z: ir.z0 }, b: { x: ir.x0, z: ir.z1 }, h: I.h });
  muri.push({ a: { x: ir.x0, z: ir.z0 }, b: { x: ir.x1, z: ir.z0 }, h: I.h });
  muri.push({ a: { x: ir.x0, z: ir.z1 }, b: { x: ir.x1, z: ir.z1 }, h: I.h });
  lucernari.push({ rect: rect(ir.x0 + 3, ir.x1 - 3, ir.z0 + 3, ir.z1 - 3), y: I.h });
  tinte.push({ x: ir.x0 + 0.02, z: izc, ry: Math.PI / 2, w: I.d, h: I.h, colore: '#efe6df' });
  arredi.push({ tipo: 'pedana', x: ir.x0 + 1.6, z: izc, w: 2.4, d: 5, h: 0.18, area: 'incontri' });
  // il talk: due sedie sulla pedana, un tavolino in mezzo, rivolte al pubblico
  for (const k of [-1, 1]) arredi.push(posa('annika', ir.x0 + 1.5, izc + k * 0.85, Math.PI / 2, 'incontri', { y: 0.18 }));
  arredi.push(posa('bloom', ir.x0 + 1.55, izc, 0, 'incontri', { y: 0.18 }));
  // tre file di sedie impilabili verso la pedana; ai lati e dietro si passa e si sta in piedi
  for (const dx of [4.4, 5.35, 6.3]) for (let j = 0; j < 6; j++) arredi.push(posa('meta', ir.x0 + dx, izc + (j - 2.5) * 0.56, -Math.PI / 2, 'incontri'));
  // l'inaugurazione: un tavolo lungo verso la vetrata e due tavolini di servizio
  arredi.push(posa('board', ir.x0 + 6.2, ir.z1 - 1.35, 0, 'incontri'));
  for (const dx of [3.9, 8.5]) arredi.push(posa('bloom', ir.x0 + dx, ir.z1 - 1.35, 0, 'incontri'));
  testi.push({ tipo: 'parete', x: ir.x0 + 0.05, z: izc, y: 3.3, ry: Math.PI / 2, w: 4.4, h: 1.1, righe: [{ t: 'Incontri', f: 'titolo' }, { t: 'Inaugurazioni e visite insieme · solo su invito' }] });

  // ---------- muri della promenade, con i varchi delle soglie ----------
  for (const s of [-1, 1]) {
    const aperture = soglie.filter(g => Math.abs(g.x - s * px) < 0.01 && !g.chiusa).map(g => ({ da: g.z - g.porta.w / 2, a: g.z + g.porta.w / 2, h: g.porta.h }));
    muri.push({ a: { x: s * px, z: -L }, b: { x: s * px, z: 0 }, h: P.h, aperture: aperture.map(a => ({ ...a })) });
  }
  muri.push({ a: { x: -px, z: -L }, b: { x: px, z: -L }, h: P.h, aperture: capitoli[0] ? [{ da: -1.3, a: 1.3, h: 3.4 }] : [] });

  // ---------- ordine di visita e cartellini ----------
  posti = posti.map((p, i) => ({ ...p, indice: i }));
  for (const a of aree) a.posti = posti.filter(p => p.area === a.id && !p.copertina).map(p => p.indice);
  const ostacoli = arredi.map(a => rect(a.x - a.w / 2 - 0.3, a.x + a.w / 2 + 0.3, a.z - a.d / 2 - 0.3, a.z + a.d / 2 + 0.3));
  const fuori = [...aree.map(a => a.rect), ...chiuse.map(c => c.rect)];
  const limiti = fuori.reduce((b, r) => ({ x0: Math.min(b.x0, r.x0), x1: Math.max(b.x1, r.x1), z0: Math.min(b.z0, r.z0), z1: Math.max(b.z1, r.z1) }), { x0: 0, x1: 0, z0: 0, z1: 0 });
  return { aree, muri, soglie, arredi, testi, lucernari, tinte, chiuse, passaggi, posti, ostacoli, ingresso, limiti, lunghezzaPromenade: L, asse: posti.findIndex(p => !p.copertina && p.parete === 'fondo' && p.area === capitoli[0]?.id) };
}

// ---------- percorribilità e percorsi ----------
const margineDi = a => a.posti?.length ? MISURE.posa : MISURE.margine;

/** In quale area si trova un punto (il passaggio conta come la sala a cui porta). */
export function areaDi(ed, p) {
  return ed.aree.find(a => contiene(a.rect, p))
    || (() => { const g = ed.passaggi.find(g => contiene(g.rect, p)); return g ? ed.aree.find(a => a.id === g.tra[1]) : null; })()
    || null;
}

/** Il visitatore può stare qui? Dentro un'area (lontano dai muri e dalle stampe), o in un passaggio, e non su un arredo. */
export function percorribile(ed, p, { arredi = true } = {}) {
  const dentro = ed.aree.some(a => contiene(a.rect, p, margineDi(a))) || ed.passaggi.some(g => contiene(g.rect, p));
  return dentro && (!arredi || !ed.ostacoli.some(o => contiene(o, p)));
}

/** Il punto percorribile più vicino dentro la stessa area (per i tocchi sul pavimento vicino ai muri). */
export function avvicina(ed, p) {
  if (percorribile(ed, p)) return { ...p };
  const a = areaDi(ed, p); if (!a) return null;
  const m = margineDi(a) + 0.05;
  const q = { x: Math.max(a.rect.x0 + m, Math.min(a.rect.x1 - m, p.x)), z: Math.max(a.rect.z0 + m, Math.min(a.rect.z1 - m, p.z)) };
  if (percorribile(ed, q)) return q;
  // dentro un arredo: si scivola fuori dal lato più vicino
  const o = ed.ostacoli.find(o => contiene(o, q));
  if (!o) return null;
  const opzioni = [{ x: o.x0 - 0.05, z: q.z }, { x: o.x1 + 0.05, z: q.z }, { x: q.x, z: o.z0 - 0.05 }, { x: q.x, z: o.z1 + 0.05 }].filter(c => percorribile(ed, c));
  opzioni.sort((u, v) => Math.hypot(u.x - q.x, u.z - q.z) - Math.hypot(v.x - q.x, v.z - q.z));
  return opzioni[0] || null;
}

/** Percorso a tappe da `da` ad `a`, passando per le porte: sale → promenade → hall e viceversa. */
export function percorso(ed, da, a) {
  const A = areaDi(ed, da), B = areaDi(ed, a);
  if (!A || !B) return [a];
  const catena = x => { const c = []; for (let k = x; k; k = ed.aree.find(y => y.id === k.padre)) c.push(k); return c; };
  const ca = catena(A), cb = catena(B);
  const comune = ca.find(x => cb.includes(x));
  const tappe = [];
  for (const x of ca) { if (x === comune) break; tappe.push(...x.via); }
  const giu = [];
  for (const x of cb) { if (x === comune) break; giu.unshift(...[...x.via].reverse()); }
  return [...tappe, ...giu, a];
}

/** Un passo che rispetta muri e arredi: se il passo pieno non si può, si scivola lungo il muro. */
export function passo(ed, da, verso) {
  if (percorribile(ed, verso)) return verso;
  const x = { x: verso.x, z: da.z }, z = { x: da.x, z: verso.z };
  if (percorribile(ed, x)) return x;
  if (percorribile(ed, z)) return z;
  return da;
}

/** Davanti all'opera: sulla normale della parete, alla distanza che inquadra la stampa con un po' di muro. */
export function davanti(posto, { fov = 55, aspetto = 0.46 } = {}) {
  const nx = Math.sin(posto.ry), nz = Math.cos(posto.ry);
  const v = (fov * Math.PI) / 180, needH = (posto.h * 1.3) / 2 / Math.tan(v / 2), needW = (posto.w * 1.3) / 2 / (Math.tan(v / 2) * aspetto);
  const min = posto.piccola ? 0.9 : 1.6, max = posto.copertina ? 8 : 5.5;
  const d = Math.max(min, Math.min(max, Math.max(needH, needW)));
  return { x: posto.x + nx * d, z: posto.z + nz * d, y: posto.y, guarda: { x: posto.x, y: posto.y, z: posto.z }, distanza: d };
}

/** Crediti di un'opera, come sul cartellino della galleria. */
export function crediti(o) {
  const righe = [];
  if (o?.autoreNome) righe.push(`Fotografia ${o.autoreNome}`);
  if (o?.modella && o.modella === o.mua) righe.push(`Modella, trucco e body painting ${o.modella}`);
  else { if (o?.modella) righe.push(`Modella ${o.modella}`); if (o?.mua) righe.push(`Trucco e body painting ${o.mua}`); }
  return righe;
}

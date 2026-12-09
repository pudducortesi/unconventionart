// La luce delle sale, calcolata una volta sola (in build, tools/cuoci-luce.mjs) e letta dalla scena come lightmap.
// Modulo puro (niente three.js, niente DOM): lo usano la cottura, la scena e i test.
//   · atlante(ed): dove sta ogni superficie (pavimenti, muri, soffitti) nella texture della luce;
//   · faretti(ed) e binari(ed): i binari a soffitto e i faretti puntati sulle stampe;
//   · cuoci(ed): l'irradianza di ogni texel: luce zenitale dei lucernari (formula esatta del poligono),
//     vetrata della hall, faretti caldi, rimbalzo caldo, occlusione ambientale di muri, angoli e arredi,
//     ombre morbide sotto tavoli e sedute.
// Unità arbitrarie: 1 ≈ un muro bianco ben illuminato. La scena moltiplica per l'esposizione.
import { contiene } from './edificio.js';

export const VERSIONE_LUCE = 3;
const DENSITA = { pavimento: 10, muro: 10, soffitto: 5 };   // texel per metro
const BORDO = 2;                                             // texel di margine attorno a ogni pezzo
export const LARGHEZZA_ATLANTE = 1024;
export const CODIFICA = 2.2;                                 // valore massimo codificato (texture sRGB 8 bit)

// colori della luce (lineari): cielo da lucernario un po' freddo, faretti 3000 K, rimbalzo caldo dalla resina
const CIELO = [0.97, 1.0, 1.04], VETRATA = [1.0, 1.0, 1.0], FARO = [1.0, 0.86, 0.70], RIMBALZO = [1.0, 0.95, 0.88];
const L_CIELO = 0.62, L_VETRATA = 0.2, I_FARO = 8.5;

const rect = (x0, x1, z0, z1) => ({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
const tocca = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
/** a meno b: fino a quattro rettangoli. */
export function sottrai(a, b) {
  if (!tocca(a, b)) return [a];
  const out = [];
  if (b.z0 > a.z0) out.push(rect(a.x0, a.x1, a.z0, b.z0));
  if (b.z1 < a.z1) out.push(rect(a.x0, a.x1, b.z1, a.z1));
  const z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1);
  if (b.x0 > a.x0) out.push(rect(a.x0, b.x0, z0, z1));
  if (b.x1 < a.x1) out.push(rect(b.x1, a.x1, z0, z1));
  return out.filter(r => r.x1 - r.x0 > 0.02 && r.z1 - r.z0 > 0.02);
}

/** Il lato «dentro» di un muro: la normale che entra in un'area (si prova su più punti dei pezzi pieni). */
export function normaleMuro(ed, m) {
  const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const cand = [{ x: -uz, z: ux }, { x: uz, z: -ux }];
  const voti = [0, 0];
  for (let k = 1; k < 20; k++) {
    const s = (k / 20) * len, x = m.a.x + ux * s, z = m.a.z + uz * s;
    cand.forEach((n, i) => { if (ed.aree.some(a => contiene(a.rect, { x: x + n.x * 0.3, z: z + n.z * 0.3 }))) voti[i]++; });
  }
  return voti[1] > voti[0] ? cand[1] : cand[0];
}

/** Le superfici dell'edificio che ricevono la luce cotta, in ordine fisso. */
export function superfici(ed) {
  const s = [];
  const areaPer = p => ed.aree.find(a => contiene(a.rect, p, -0.01));
  for (const a of ed.aree) {
    const r = a.rect;
    s.push({ id: `pav:${a.id}`, tipo: 'pavimento', area: a.id, o: { x: r.x0, y: 0, z: r.z0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 }, lu: r.x1 - r.x0, lv: r.z1 - r.z0, n: { x: 0, y: 1, z: 0 } });
  }
  ed.passaggi.forEach((g, i) => {
    let pezzi = [g.rect];
    for (const a of ed.aree) pezzi = pezzi.flatMap(p => sottrai(p, a.rect));
    pezzi.forEach((r, k) => s.push({ id: `pas:${i}:${k}`, tipo: 'pavimento', area: g.tra[1], o: { x: r.x0, y: 0, z: r.z0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 }, lu: r.x1 - r.x0, lv: r.z1 - r.z0, n: { x: 0, y: 1, z: 0 }, rect: r }));
  });
  ed.muri.forEach((m, i) => {
    if (m.vetrata) return;
    const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, len = Math.hypot(dx, dz), n = normaleMuro(ed, m);
    const mezzo = { x: (m.a.x + m.b.x) / 2 + n.x * 0.3, z: (m.a.z + m.b.z) / 2 + n.z * 0.3 };
    const a = areaPer(mezzo) || ed.aree.find(a => [0.2, 0.8].some(t => contiene(a.rect, { x: m.a.x + dx * t + n.x * 0.3, z: m.a.z + dz * t + n.z * 0.3 })));
    s.push({ id: `muro:${i}`, tipo: 'muro', area: a?.id, o: { x: m.a.x, y: 0, z: m.a.z }, u: { x: dx / len, y: 0, z: dz / len }, v: { x: 0, y: 1, z: 0 }, lu: len, lv: m.h, n: { x: n.x, y: 0, z: n.z }, muro: i });
  });
  for (const a of ed.aree) {
    const r = a.rect;
    s.push({ id: `sof:${a.id}`, tipo: 'soffitto', area: a.id, o: { x: r.x0, y: a.altezza, z: r.z0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 }, lu: r.x1 - r.x0, lv: r.z1 - r.z0, n: { x: 0, y: -1, z: 0 } });
  }
  return s;
}

/** Impaginazione a scaffali: ogni superficie ha il suo riquadro di texel. Deterministica. */
export function atlante(ed) {
  const sup = superfici(ed);
  const W = LARGHEZZA_ATLANTE;
  for (const c of sup) { c.dens = DENSITA[c.tipo]; c.tw = Math.ceil(c.lu * c.dens) + 2 * BORDO; c.th = Math.ceil(c.lv * c.dens) + 2 * BORDO; }
  const ordine = sup.map((c, i) => i).sort((a, b) => sup[b].th - sup[a].th || a - b);
  let x = 0, y = 0, riga = 0;
  for (const i of ordine) {
    const c = sup[i];
    if (c.tw > W) { c.dens = (W - 2 * BORDO - 1) / c.lu; c.tw = W; c.th = Math.ceil(c.lv * c.dens) + 2 * BORDO; }
    if (x + c.tw > W) { x = 0; y += riga; riga = 0; }
    c.px = x; c.py = y; x += c.tw; riga = Math.max(riga, c.th);
  }
  let H = 64; while (H < y + riga) H *= 2;
  const mappa = new Map(sup.map(c => [c.id, c]));
  const chiave = firma(JSON.stringify([VERSIONE_LUCE, W, H, sup.map(c => [c.id, c.px, c.py, c.tw, c.th, +c.lu.toFixed(3), +c.lv.toFixed(3), c.o]), faretti(ed).map(f => [f.x, f.y, f.z].map(v => +v.toFixed(2))), ed.arredi.map(a => [a.pezzo || a.tipo, +a.x.toFixed(2), +a.z.toFixed(2)])]));
  return { W, H, superfici: sup, mappa, chiave };
}

/** Coordinate (u, v) nella texture della luce per un punto del mondo su una superficie (flipY di three.js). */
export function uvLuce(at, c, p) {
  const a = (p.x - c.o.x) * c.u.x + (p.y - c.o.y) * c.u.y + (p.z - c.o.z) * c.u.z;
  const b = (p.x - c.o.x) * c.v.x + (p.y - c.o.y) * c.v.y + (p.z - c.o.z) * c.v.z;
  const px = c.px + BORDO + Math.max(0, Math.min(c.lu, a)) * c.dens, py = c.py + BORDO + Math.max(0, Math.min(c.lv, b)) * c.dens;
  return [px / at.W, 1 - py / at.H];
}

function firma(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

// ---------- binari e faretti ----------
/** Un faretto per stampa (sui Provini uno ogni due colonne), appeso a un binario parallelo alla parete. */
export function faretti(ed) {
  const out = [];
  const perParete = new Map();
  for (const p of ed.posti) {
    const a = ed.aree.find(x => x.id === p.area); if (!a) continue;
    const k = `${p.area}:${p.parete}`;
    if (!perParete.has(k)) perParete.set(k, []);
    perParete.get(k).push(p);
  }
  for (const [k, lista] of perParete) {
    const a = ed.aree.find(x => x.id === lista[0].area), H = a.altezza;
    const n = lista[0].n || { x: Math.sin(lista[0].ry), z: Math.cos(lista[0].ry) };
    // a circa 30° dalla verticale della stampa; mai dentro il pozzo di un lucernario
    let dist = Math.min(a.tipo === 'hall' ? 2.6 : 2.1, (H - 1.7) * 0.6);
    for (const l of ed.lucernari) for (const p of lista) {
      const r = l.rect, x = p.x + n.x * dist, z = p.z + n.z * dist;
      if (x > r.x0 - 0.25 && x < r.x1 + 0.25 && z > r.z0 - 0.25 && z < r.z1 + 0.25) {
        const bordo = n.x ? (n.x > 0 ? r.x0 - p.x : p.x - r.x1) : (n.z > 0 ? r.z0 - p.z : p.z - r.z1);
        dist = Math.max(0.9, Math.min(dist, bordo - 0.3));
      }
    }
    const piccole = lista[0].piccola;
    // le colonne (stesso punto sulla parete), poi un faretto per colonna, o per due colonne di provini
    const colonne = [];
    for (const p of lista) { const c = colonne.find(c => Math.hypot(c.x - p.x, c.z - p.z) < 0.05); if (c) c.p.push(p); else colonne.push({ x: p.x, z: p.z, p: [p] }); }
    const passo = piccole ? 2 : 1;
    for (let i = 0; i < colonne.length; i += passo) {
      const gruppo = colonne.slice(i, i + passo), tutte = gruppo.flatMap(c => c.p);
      const cx = gruppo.reduce((s, c) => s + c.x, 0) / gruppo.length, cz = gruppo.reduce((s, c) => s + c.z, 0) / gruppo.length;
      const cy = tutte.reduce((s, p) => s + p.y, 0) / tutte.length;
      const larg = piccole ? 1.9 : Math.max(...tutte.map(p => Math.max(p.w, p.h)));
      out.push({ x: cx + n.x * dist, y: H - 0.32, z: cz + n.z * dist, mira: { x: cx - n.x * 0.04, y: cy, z: cz - n.z * 0.04 }, area: a.id, parete: k,
        cono: Math.atan((larg * 0.62) / Math.hypot(dist, H - 0.32 - cy)), n, larg, posti: tutte.map(p => p.indice) });
    }
  }
  return out;
}

/** I binari a soffitto: uno per parete con stampe, lungo quanto i suoi faretti più un metro. */
export function binari(ed) {
  const per = new Map();
  for (const f of faretti(ed)) { if (!per.has(f.parete)) per.set(f.parete, []); per.get(f.parete).push(f); }
  return [...per.values()].map(l => {
    const t = { x: -l[0].n.z, z: l[0].n.x };
    const s = l.map(f => f.x * t.x + f.z * t.z), s0 = Math.min(...s) - 0.9, s1 = Math.max(...s) + 0.9, d = l[0].x * l[0].n.x + l[0].z * l[0].n.z;
    const a = ed.aree.find(x => x.id === l[0].area);
    return { a: { x: t.x * s0 + l[0].n.x * d, z: t.z * s0 + l[0].n.z * d }, b: { x: t.x * s1 + l[0].n.x * d, z: t.z * s1 + l[0].n.z * d }, y: a.altezza, area: a.id };
  });
}

// ---------- geometria per i raggi ----------
// Ingombri degli arredi per le ombre: solo le parti che fanno ombra davvero (piani, sedute, casse).
const SAGOME = {
  kubit: [[0.06, 1]], boss120: [[0.06, 1]], boss160: [[0.06, 1]], pedana: [[0, 1]],
  radar: [[0.95, 1], [0, 0.95, 0.25]], vernissage: [[0.92, 1]], board: [[0.96, 1]], bloom: [[0.95, 1]],
  oriental: [[0.62, 1]], annika: [[0.5, 0.62, 0.9], [0.62, 1, 0.9]], meta: [[0.56, 0.62, 0.9]], lounge317: [[0.38, 0.7, 0.8]],
};
function scatoleArredi(ed) {
  const out = [];
  for (const a of ed.arredi) {
    const y0 = a.y || 0, h = a.h || 0.2, sag = SAGOME[a.pezzo || a.tipo] || [[0, 1]];
    for (const [f0, f1, k = 1] of sag) {
      const w = a.w * (k < 1 ? k : 1), d = a.d * (k < 1 ? k : 1);
      out.push({ x0: a.x - w / 2, x1: a.x + w / 2, y0: y0 + h * f0, y1: y0 + h * f1, z0: a.z - d / 2, z1: a.z + d / 2 });
    }
  }
  return out;
}
/** I pezzi pieni dei muri, come rettangoli verticali (per l'occlusione negli angoli). */
function pezziMuri(ed) {
  const out = [];
  for (const m of ed.muri) {
    const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const lungoX = Math.abs(dx) > Math.abs(dz), s0 = lungoX ? m.a.x : m.a.z, verso = Math.sign(lungoX ? dx : dz);
    const ap = (m.aperture || []).map(o => { const u = [(o.da - s0) * verso, (o.a - s0) * verso].sort((p, q) => p - q); return { da: u[0], a: u[1], h: o.h }; }).sort((p, q) => p.da - q.da);
    const pezzo = (da, a, y0, y1) => { if (a - da > 0.01 && y1 - y0 > 0.01) out.push({ ax: m.a.x + ux * da, az: m.a.z + uz * da, bx: m.a.x + ux * a, bz: m.a.z + uz * a, y0, y1, ux, uz }); };
    let s = 0;
    for (const o of ap) { pezzo(s, o.da, 0, m.h); pezzo(o.da, o.a, o.h, m.h); s = o.a; }
    pezzo(s, len, 0, m.h);
  }
  return out;
}
function raggioScatola(o, d, b, max) {
  let t0 = 0, t1 = max;
  for (const [oo, dd, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return Infinity; continue; }
    let a = (lo - oo) / dd, c = (hi - oo) / dd; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
  }
  return t0;
}
function raggioMuro(o, d, w, max) {
  // piano verticale del pezzo: normale (−uz, ux)
  const nx = -w.uz, nz = w.ux, den = d.x * nx + d.z * nz;
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = ((w.ax - o.x) * nx + (w.az - o.z) * nz) / den;
  if (t <= 1e-4 || t > max) return Infinity;
  const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
  const s = (px - w.ax) * w.ux + (pz - w.az) * w.uz, L = Math.hypot(w.bx - w.ax, w.bz - w.az);
  return s >= 0 && s <= L && py >= w.y0 && py <= w.y1 ? t : Infinity;
}

// ---------- irradianza da un poligono di luce (Lambert), ritagliato all'emisfero ----------
function irradianzaPoligono(p, n, vertici) {
  // ritaglio al piano tangente (Sutherland–Hodgman), poi la formula del contorno
  const lato = q => (q.x - p.x) * n.x + (q.y - p.y) * n.y + (q.z - p.z) * n.z - 1e-4;
  let poli = [];
  for (let i = 0; i < vertici.length; i++) {
    const a = vertici[i], b = vertici[(i + 1) % vertici.length], da = lato(a), db = lato(b);
    if (da >= 0) poli.push(a);
    if (da >= 0 !== db >= 0) { const t = da / (da - db); poli.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }); }
  }
  if (poli.length < 3) return 0;
  const v = poli.map(q => { const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, l = Math.hypot(x, y, z) || 1e-9; return { x: x / l, y: y / l, z: z / l }; });
  let somma = 0;
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length];
    const c = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)), th = Math.acos(c);
    let cx = a.y * b.z - a.z * b.y, cy = a.z * b.x - a.x * b.z, cz = a.x * b.y - a.y * b.x; const l = Math.hypot(cx, cy, cz);
    if (l < 1e-9) continue;
    somma += th * (cx * n.x + cy * n.y + cz * n.z) / l;
  }
  return Math.abs(somma) / 2;   // = π × fattore di forma
}

// direzioni fisse, distribuite a coseno sull'emisfero +y (spirale di Fibonacci): rumore zero, risultato ripetibile
const DIREZIONI = Array.from({ length: 20 }, (_, i) => { const u = (i + 0.5) / 20, a = i * Math.PI * (3 - Math.sqrt(5)); return [Math.cos(a) * Math.sqrt(u), Math.sqrt(1 - u), Math.sin(a) * Math.sqrt(u)]; });
function base(n) {
  const t = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  let bx = t.y * n.z - t.z * n.y, by = t.z * n.x - t.x * n.z, bz = t.x * n.y - t.y * n.x; const l = Math.hypot(bx, by, bz); bx /= l; by /= l; bz /= l;
  return [{ x: bx, y: by, z: bz }, { x: n.y * bz - n.z * by, y: n.z * bx - n.x * bz, z: n.x * by - n.y * bx }];
}

/** Cuoce l'atlante: restituisce { W, H, dati: Float32Array RGB } in unità lineari. */
export function cuoci(ed, at = atlante(ed)) {
  const { W, H } = at;
  const dati = new Float32Array(W * H * 3);
  const muri = pezziMuri(ed), arredi = scatoleArredi(ed), fari = faretti(ed);
  const luci = ed.lucernari.map(l => {
    const a = ed.aree.find(x => contiene(x.rect, { x: (l.rect.x0 + l.rect.x1) / 2, z: (l.rect.z0 + l.rect.z1) / 2 }));
    const y = l.y - 0.02, r = l.rect;
    // campioni per le ombre morbide sotto gli arredi
    const camp = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) camp.push({ x: r.x0 + (i + 0.5) / 4 * (r.x1 - r.x0), y, z: r.z0 + (j + 0.5) / 4 * (r.z1 - r.z0) });
    return { area: a?.id, L: L_CIELO, c: CIELO, poli: [{ x: r.x0, y, z: r.z0 }, { x: r.x1, y, z: r.z0 }, { x: r.x1, y, z: r.z1 }, { x: r.x0, y, z: r.z1 }], camp };
  });
  const vetrate = ed.muri.filter(m => m.vetrata).map(m => {
    const a = ed.aree.find(x => contiene(x.rect, { x: (m.a.x + m.b.x) / 2, z: (m.a.z + m.b.z) / 2 - 0.3 }) || contiene(x.rect, { x: (m.a.x + m.b.x) / 2, z: (m.a.z + m.b.z) / 2 + 0.3 }));
    const camp = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) camp.push({ x: m.a.x + (m.b.x - m.a.x) * (i + 0.5) / 6, y: 0.5 + j * 2.5, z: m.a.z + (m.b.z - m.a.z) * (i + 0.5) / 6 });
    return { area: a?.id, L: L_VETRATA, c: VETRATA, poli: [{ x: m.a.x, y: 0, z: m.a.z }, { x: m.b.x, y: 0, z: m.b.z }, { x: m.b.x, y: m.h, z: m.b.z }, { x: m.a.x, y: m.h, z: m.a.z }], camp };
  });
  const sorgenti = [...luci, ...vetrate];
  // Come il fotografo che espone ogni sala: dove il lucernario è molto grande (la hall) la sua luce si tara
  // perché il pavimento non bruci; le sale piccole restano come sono.
  for (const a of ed.aree) {
    const mie = sorgenti.filter(s => s.area === a.id); if (!mie.length) continue;
    let somma = 0, n = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const p = { x: a.rect.x0 + (i + 0.5) / 6 * (a.rect.x1 - a.rect.x0), y: 0.01, z: a.rect.z0 + (j + 0.5) / 6 * (a.rect.z1 - a.rect.z0) };
      for (const s of mie) somma += irradianzaPoligono(p, { x: 0, y: 1, z: 0 }, s.poli) * s.L; n++;
    }
    const media = somma / n, tetto = 0.24;
    if (media > tetto) for (const s of mie) s.L *= tetto / media;
  }
  const aoR = 1.1, aoRmax = 1.7;

  const occluso = (o, d, max, vicini) => {
    let t = Infinity;
    for (const b of vicini.box) t = Math.min(t, raggioScatola(o, d, b, max));
    for (const w of vicini.muri) t = Math.min(t, raggioMuro(o, d, w, max));
    if (vicini.piani) for (const yp of vicini.piani) { if (Math.abs(d.y) > 1e-6) { const tt = (yp - o.y) / d.y; if (tt > 1e-4 && tt < t) t = tt; } }
    return t;
  };

  // primo passaggio: luce diretta e occlusione per texel; poi il rimbalzo per area
  const diretta = new Float32Array(W * H * 3), ao = new Float32Array(W * H).fill(1), areaTexel = new Int16Array(W * H).fill(-1), soffitto = new Uint8Array(W * H);
  const idArea = new Map(ed.aree.map((a, i) => [a.id, i]));
  const somma = ed.aree.map(() => [0, 0, 0, 0]);
  for (const c of at.superfici) {
    const ai = idArea.get(c.area) ?? -1, area = ed.aree[ai];
    const mie = sorgenti.filter(s => s.area === c.area);
    const mieFari = fari.filter(f => f.area === c.area);
    const [t1, t2] = base(c.n);
    // geometria vicina: muri e arredi dentro (o accanto) al riquadro della superficie
    const bb = { x0: Math.min(c.o.x, c.o.x + c.u.x * c.lu + c.v.x * c.lv) - aoRmax, x1: Math.max(c.o.x, c.o.x + c.u.x * c.lu + c.v.x * c.lv) + aoRmax, z0: Math.min(c.o.z, c.o.z + c.u.z * c.lu + c.v.z * c.lv) - aoRmax, z1: Math.max(c.o.z, c.o.z + c.u.z * c.lu + c.v.z * c.lv) + aoRmax };
    const muriV = muri.filter(w => Math.max(w.ax, w.bx) >= bb.x0 && Math.min(w.ax, w.bx) <= bb.x1 && Math.max(w.az, w.bz) >= bb.z0 && Math.min(w.az, w.bz) <= bb.z1);
    const boxV = arredi.filter(b => b.x1 >= bb.x0 && b.x0 <= bb.x1 && b.z1 >= bb.z0 && b.z0 <= bb.z1);
    const piani = c.tipo === 'muro' ? [0, area ? area.altezza : 6] : null;
    for (let j = 0; j < c.th; j++) for (let i = 0; i < c.tw; i++) {
      const a = Math.max(0, Math.min(c.lu, (i + 0.5 - BORDO) / c.dens)), b = Math.max(0, Math.min(c.lv, (j + 0.5 - BORDO) / c.dens));
      const p = { x: c.o.x + c.u.x * a + c.v.x * b, y: c.o.y + c.u.y * a + c.v.y * b, z: c.o.z + c.u.z * a + c.v.z * b };
      const q = { x: p.x + c.n.x * 0.012, y: p.y + c.n.y * 0.012, z: p.z + c.n.z * 0.012 };
      const k = (c.py + j) * W + c.px + i;
      // vicinato del texel per i raggi
      const vic = { muri: muriV.filter(w => { const L = Math.hypot(w.bx - w.ax, w.bz - w.az), s = Math.max(0, Math.min(L, (q.x - w.ax) * w.ux + (q.z - w.az) * w.uz)); return Math.hypot(q.x - (w.ax + w.ux * s), q.z - (w.az + w.uz * s)) < aoRmax; }), box: boxV.filter(bx => q.x > bx.x0 - aoRmax && q.x < bx.x1 + aoRmax && q.z > bx.z0 - aoRmax && q.z < bx.z1 + aoRmax), piani };
      // occlusione ambientale (raggi corti)
      let occ = 0;
      for (const [dx, dy, dz] of DIREZIONI) {
        const d = { x: t1.x * dx + c.n.x * dy + t2.x * dz, y: t1.y * dx + c.n.y * dy + t2.y * dz, z: t1.z * dx + c.n.z * dy + t2.z * dz };
        const R = c.tipo === 'pavimento' ? 1.7 : aoR;
        const t = occluso(q, d, R, vic);
        if (t < R) occ += Math.pow(1 - t / R, c.tipo === 'pavimento' ? 0.9 : 1.4);
      }
      const A = 1 - Math.min(0.85, 1.25 * occ / DIREZIONI.length);
      // luce diretta: lucernari e vetrata (forma esatta), con le ombre degli arredi sui pavimenti
      let r = 0, g = 0, bl = 0;
      for (const s of mie) {
        let E = irradianzaPoligono(q, c.n, s.poli) * s.L;
        if (E <= 0) continue;
        if (c.tipo === 'pavimento' && vic.box.length) {
          let vis = 0;
          for (const t of s.camp) { const d = { x: t.x - q.x, y: t.y - q.y, z: t.z - q.z }, l = Math.hypot(d.x, d.y, d.z); d.x /= l; d.y /= l; d.z /= l; if (occluso(q, d, l, { box: vic.box, muri: [] }) >= l) vis++; }
          E *= vis / s.camp.length;
        }
        r += E * s.c[0]; g += E * s.c[1]; bl += E * s.c[2];
      }
      // faretti: cono morbido, legge dell'inverso del quadrato, coseno sulla superficie
      for (const f of mieFari) {
        const dx = q.x - f.x, dy = q.y - f.y, dz = q.z - f.z, l2 = dx * dx + dy * dy + dz * dz, l = Math.sqrt(l2);
        const cosS = -(dx * c.n.x + dy * c.n.y + dz * c.n.z) / l; if (cosS <= 0) continue;
        const ax = f.mira.x - f.x, ay = f.mira.y - f.y, az = f.mira.z - f.z, al = Math.hypot(ax, ay, az);
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * ax + dy * ay + dz * az) / (l * al))));
        const bordo = f.cono * 1.1, cuore = f.cono * 0.7;
        if (ang > bordo * 1.6) continue;
        const k1 = ang < cuore ? 1 : ang < bordo ? 1 - 0.75 * ((ang - cuore) / (bordo - cuore)) ** 1.5 : 0.25 * Math.max(0, 1 - (ang - bordo) / (bordo * 0.6)) ** 2;
        const I = I_FARO * (f.larg < 1.2 ? 0.55 : 1) * k1 * cosS / l2;
        r += I * FARO[0]; g += I * FARO[1]; bl += I * FARO[2];
      }
      diretta[k * 3] = r; diretta[k * 3 + 1] = g; diretta[k * 3 + 2] = bl; ao[k] = A; areaTexel[k] = ai; soffitto[k] = c.tipo === 'soffitto' ? 1 : 0;
      if (ai >= 0 && i >= BORDO && j >= BORDO && i < c.tw - BORDO && j < c.th - BORDO) {
        const peso = c.tipo === 'soffitto' ? 0.5 : 1;
        somma[ai][0] += (r + g + bl) / 3 * peso; somma[ai][3] += peso;
      }
    }
  }
  // rimbalzo: stanze bianche, più giri di luce; caldo per la resina. Si attenua negli angoli (occlusione).
  const media = somma.map(s => s[3] ? s[0] / s[3] : 0.3);
  for (let k = 0; k < W * H; k++) {
    if (areaTexel[k] < 0) continue;
    const ind = (0.12 + media[areaTexel[k]] * 1.05) * ao[k] * (soffitto[k] ? 1.55 : 1);
    const d = 0.55 + 0.45 * ao[k];
    for (let c = 0; c < 3; c++) dati[k * 3 + c] = diretta[k * 3 + c] * d + ind * RIMBALZO[c];
    // come in una foto d'architettura a più esposizioni: le zone molto illuminate si comprimono, non bruciano
    const Y = 0.2126 * dati[k * 3] + 0.7152 * dati[k * 3 + 1] + 0.0722 * dati[k * 3 + 2], G = 0.8;
    if (Y > G) { const Y2 = G + (Y - G) / (1 + (Y - G) * 1.3), f = Y2 / Y; for (let c = 0; c < 3; c++) dati[k * 3 + c] *= f; }
  }
  return { W, H, dati, ao, chiave: at.chiave };
}

/** Da lineare a 8 bit sRGB, scalato su CODIFICA: la scena moltiplica per CODIFICA (lightMapIntensity).
 *  Nel canale alfa l'occlusione ambientale: la scena la usa per spegnere i riflessi sotto tavoli e sedute. */
export function codifica({ W, H, dati, ao }) {
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    for (let c = 0; c < 3; c++) {
      const v = Math.max(0, Math.min(1, dati[i * 3 + c] / CODIFICA));
      const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
      out[i * 4 + c] = Math.round(s * 255);
    }
    out[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, ao ? ao[i] : 1)) * 255);
  }
  return out;
}

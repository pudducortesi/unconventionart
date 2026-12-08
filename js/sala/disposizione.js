// Una sala bianca per ogni capitolo (autore + serie). Le misure crescono con le opere: nessuna sala vuota,
// nessuna sala «prevista». Coordinate nel mondo comuni a tutti (servono agli Incontri per le posizioni).
export const SALA = { altezza: 4.4, centro: 1.95, passo: 3.1, posa: 1.2, distanza: 40, lato: 2.0, latoOrizzontale: 2.3 };

export function misuraStampa(larghezza, altezza) {
  const ar = larghezza / altezza;
  return ar >= 1 ? { w: SALA.latoOrizzontale, h: SALA.latoOrizzontale / ar } : { w: SALA.lato * ar, h: SALA.lato };
}

export function disponiSale(capitoli, opere) {
  return capitoli.filter(c => c.opere?.length).map((c, k) => {
    const n = c.opere.length;
    const fondo = n <= 4 ? n : Math.ceil(n / 3);
    const lati = Math.ceil((n - fondo) / 2);
    const larghezza = Math.max(12, fondo * SALA.passo + 2.4);
    const profondita = Math.max(10, lati * SALA.passo + 3.6);
    const cz = -k * SALA.distanza;
    const fondoZ = cz - profondita / 2;
    const posti = [];
    const lungoLato = (i, tot) => cz + profondita / 2 - 2.6 - (i + 0.5) * ((profondita - 3.4) / tot);
    // ordine di visita: parete sinistra dall'ingresso verso il fondo, parete di fondo, parete destra a tornare
    const sinistra = Math.min(lati, n - fondo), destra = n - fondo - sinistra;
    let i = 0;
    for (let j = 0; j < sinistra; j++) posti.push({ x: -larghezza / 2, z: lungoLato(j, sinistra), ry: Math.PI / 2, opera: c.opere[i++] });
    for (let j = 0; j < fondo; j++) posti.push({ x: -larghezza / 2 + (j + 0.5) * (larghezza / fondo), z: fondoZ, ry: 0, opera: c.opere[i++] });
    for (let j = destra - 1; j >= 0; j--) posti.push({ x: larghezza / 2, z: lungoLato(j, destra), ry: -Math.PI / 2, opera: c.opere[i++] });
    for (const p of posti) Object.assign(p, misuraStampa(opere[p.opera]?.larghezza || 2, opere[p.opera]?.altezza || 3), { y: SALA.centro });
    return {
      id: c.id, titolo: c.titolo, autore: c.autore, autoreNome: c.autoreNome, indice: k, cz, larghezza, profondita, posti,
      ingresso: { x: 0, z: cz + profondita / 2 - Math.min(5, profondita / 2 - 0.5) },
    };
  });
}

/** Il visitatore resta dentro la sala, oltre la linea di posa: nessuno si ferma davanti a una stampa. */
export function dentro(sala, p) {
  const m = SALA.posa;
  return {
    x: Math.max(-sala.larghezza / 2 + m, Math.min(sala.larghezza / 2 - m, p.x)),
    z: Math.max(sala.cz - sala.profondita / 2 + m, Math.min(sala.cz + sala.profondita / 2 - 0.6, p.z)),
  };
}

export function salaDi(sale, p) {
  return sale.find(s => Math.abs(p.z - s.cz) <= s.profondita / 2 + 1 && Math.abs(p.x) <= s.larghezza / 2 + 1) || null;
}

/** Punto di vista «davanti all'opera»: sulla normale della parete, a una distanza che inquadra la stampa. */
export function davanti(posto, { fov = 55, aspetto = 0.46 } = {}) {
  const nx = Math.sin(posto.ry), nz = Math.cos(posto.ry);
  const v = (fov * Math.PI) / 180, needH = (posto.h * 1.25) / 2 / Math.tan(v / 2), needW = (posto.w * 1.25) / 2 / (Math.tan(v / 2) * aspetto);
  const d = Math.max(1.6, Math.min(5.2, Math.max(needH, needW)));
  return { x: posto.x + nx * d, z: posto.z + nz * d, y: posto.y, guarda: { x: posto.x, y: posto.y, z: posto.z }, distanza: d };
}

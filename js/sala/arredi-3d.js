// Gli arredi in 3D: versioni semplificate, «ispirate a» pezzi del gruppo Alivar (Alivar, Mvsevm,
// Interno Italiano), costruite qui con le misure dei cataloghi ufficiali. Nessun file 3D del produttore
// (vedi js/sala/arredi.js): zero byte da scaricare oltre a questo codice.
// Ogni modello ha l'origine a terra, al centro dell'ingombro, e il fronte verso +z.
// Tutte le copie di uno stesso pezzo diventano un'unica InstancedMesh per parte: poche chiamate di disegno.
import * as T from '../../vendor/three.module.js';
import { CATALOGO } from './arredi.js';

let M;
// Materiali PBR: laccati satinati, tessuto e pelle con il loro rilievo, frassino tinto rovere venato, marmo Calacatta,
// metalli verniciati e cromo. Le texture (images/sale, procedurali) arrivano dalla scena; senza, restano i colori.
function materiali(tex = {}) {
  if (M) return M;
  const std = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  const rip = (t, n) => { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.repeat.set(n, n); return c; };
  const nrm = (t, n, k) => t ? { normalMap: rip(t, n), normalScale: new T.Vector2(k, k) } : {};
  M = {
    laccato: std('#f2f1ed', { roughness: 0.32 }),                                   // laccato bianco satinato, ghisa bianca
    tessuto: std('#ebe7df', { roughness: 0.96, ...nrm(tex.tessutoN, 6, 0.5) }),     // tessuto bianco caldo
    guscio: std('#ebe7df', { roughness: 0.96, side: T.DoubleSide, ...nrm(tex.tessutoN, 3, 0.5) }),
    pelle: std('#f3efe8', { roughness: 0.52, ...nrm(tex.pelleN, 2, 0.35) }),
    marmo: std('#ffffff', { roughness: 0.18, map: rip(tex.marmo, 1) }),
    venatura: std('#d9d5cd', { roughness: 0.3 }),                                     // il filo grigio sullo spessore del marmo
    rovere: std('#ffffff', { roughness: 0.62, map: rip(tex.legno, 1), ...nrm(tex.legnoN, 1, 0.4) }), // frassino tinto rovere
    nero: std('#1c1c1b', { roughness: 0.45, metalness: 0.25 }),                       // acciaio verniciato nero, puntali
    antracite: std('#3a3e43', { roughness: 0.5, metalness: 0.3 }),                    // RAL 7016
    cromo: std('#f0f0f0', { roughness: 0.12, metalness: 1 }),
    fuga: std('#cbc7bf', { roughness: 0.7 }),                                         // le fughe tra le ante
  };
  if (!tex.legno) M.rovere.color.set('#d8ccb6');
  if (!tex.marmo) M.marmo.color.set('#f1efea');
  return M;
}

const cache = new Map();
const geo = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));
const cil = (r0, r1, h, s = 20) => geo(`c${r0},${r1},${h},${s}`, () => new T.CylinderGeometry(r0, r1, h, s));
/** Pianta rettangolare con gli spigoli arrotondati (raggio r), estrusa in altezza da 0 a h. */
const tondo = (w, d, h, r) => geo(`t${w},${d},${h},${r}`, () => {
  const s = new T.Shape(), x = w / 2, z = d / 2, q = Math.min(r, x, z);
  s.moveTo(-x + q, -z); s.lineTo(x - q, -z); s.quadraticCurveTo(x, -z, x, -z + q); s.lineTo(x, z - q); s.quadraticCurveTo(x, z, x - q, z);
  s.lineTo(-x + q, z); s.quadraticCurveTo(-x, z, -x, z - q); s.lineTo(-x, -z + q); s.quadraticCurveTo(-x, -z, -x + q, -z);
  const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 });
  g.rotateX(-Math.PI / 2); return g;
});

// Una parte: geometria, materiale, posizione e rotazione nel modello.
const P = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => ({ g, m, x, y, z, rx, ry, rz });

const MODELLI = {
  // Kubit: cassa laccata a fronti complanari su base arretrata a lame, piano in marmo, maniglia a gola.
  kubit({ l, p, h }) {
    const base = 0.22, piano = 0.02, cassa = h - base - piano;
    return [
      P(box(0.02, base, p - 0.12), M.laccato, -l / 2 + 0.25, base / 2, 0), P(box(0.02, base, p - 0.12), M.laccato, l / 2 - 0.25, base / 2, 0),
      P(box(l - 0.5, 0.02, 0.04), M.laccato, 0, base - 0.01, 0),
      P(box(l, cassa, p), M.laccato, 0, base + cassa / 2, 0),
      P(box(l, piano, p), M.marmo, 0, h - piano / 2, 0),
      P(box(l - 0.02, 0.012, 0.004), M.fuga, 0, h - piano - 0.05, p / 2 + 0.001),
      ...[-l / 4, 0, l / 4].map(x => P(box(0.005, cassa - 0.1, 0.004), M.fuga, x, base + (cassa - 0.1) / 2, p / 2 + 0.001)),
    ];
  },
  // Annika: guscio avvolgente alto, seduta imbottita, quattro gambe affusolate.
  annika({ l, p, h }) {
    const s = 0.47, gamba = cil(0.011, 0.017, s - 0.07, 10);
    return [
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => P(gamba, M.laccato, a * (l / 2 - 0.05), (s - 0.07) / 2, b * (p / 2 - 0.09))),
      P(tondo(l - 0.02, p - 0.08, 0.07, 0.1), M.tessuto, 0, s - 0.07, 0.02),
      P(geo('annika-guscio', () => new T.CylinderGeometry(l / 2, l / 2 - 0.02, h - s + 0.04, 22, 1, true, Math.PI - 1.9, 3.8)), M.guscio, 0, (h + s - 0.04) / 2, -0.02),
    ];
  },
  // Radar XL: piano tondo a lama su un unico fuso a lamelle che si stringe a metà.
  radar({ l, h }) {
    const fuso = geo('radar-fuso', () => new T.LatheGeometry([[0.4, 0], [0.4, 0.015], [0.09, h * 0.48], [0.3, h - 0.035], [0.31, h - 0.03]].map(([x, y]) => new T.Vector2(x, y)), 12));
    return [P(fuso, M.laccato), P(cil(l / 2, l / 2 - 0.01, 0.03, 48), M.marmo, 0, h - 0.015, 0)];
  },
  // Boss: cuscino squadrato e morbido che galleggia su una base sottile in tubolare.
  boss({ l, p, h }) {
    return [
      P(box(l - 0.22, 0.03, 0.03), M.nero, 0, 0.015, -(p / 2 - 0.12)), P(box(l - 0.22, 0.03, 0.03), M.nero, 0, 0.015, p / 2 - 0.12),
      P(box(0.03, 0.03, p - 0.24), M.nero, -(l / 2 - 0.12), 0.015, 0), P(box(0.03, 0.03, p - 0.24), M.nero, l / 2 - 0.12, 0.015, 0),
      P(box(l - 0.3, 0.07, p - 0.3), M.nero, 0, 0.065, 0),
      P(tondo(l, p, h - 0.1, 0.07), M.tessuto, 0, 0.1, 0),
    ];
  },
  // Oriental Bench: cuscino lungo su telaio in frassino a quattro gambe, puntali neri.
  oriental({ l, p, h }) {
    const g = h - 0.08;
    return [
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [
        P(box(0.035, g - 0.02, 0.035), M.rovere, a * (l / 2 - 0.06), 0.02 + (g - 0.02) / 2, b * (p / 2 - 0.05)),
        P(box(0.036, 0.02, 0.036), M.nero, a * (l / 2 - 0.06), 0.01, b * (p / 2 - 0.05)),
      ]),
      P(box(l - 0.12, 0.035, p - 0.1), M.rovere, 0, g - 0.0175, 0),
      P(tondo(l, p, 0.08, 0.03), M.tessuto, 0, g, 0),
    ];
  },
  // 317: telaio continuo in tubolare cromato (pattino a terra che risale e diventa seduta), cuscino a tre falde.
  lounge317({ l, p }) {
    const z = p / 2, linea = [[-z + 0.1, 0.8], [-z + 0.45, 0.42], [0.05, 0.33], [z - 0.05, 0.43]];
    const parti = [];
    const percorso = geo('317-tubo', () => new T.TubeGeometry(new T.CatmullRomCurve3([
      [z - 0.03, 0.43], [z, 0.2], [z - 0.2, 0.015], [-z + 0.35, 0.015], [-z + 0.15, 0.12], [-z + 0.25, 0.36], [-z + 0.1, 0.8],
    ].map(([zz, y]) => new T.Vector3(0, y, zz))), 40, 0.012, 6));
    for (const s of [-1, 1]) parti.push(P(percorso, M.cromo, s * (l / 2 - 0.03), 0, 0));
    for (let i = 0; i < linea.length - 1; i++) {
      const [z0, y0] = linea[i], [z1, y1] = linea[i + 1], len = Math.hypot(z1 - z0, y1 - y0);
      parti.push(P(box(l - 0.06, 0.07, len + 0.04), M.pelle, 0, (y0 + y1) / 2 + 0.03, (z0 + z1) / 2, -Math.atan2(y1 - y0, z1 - z0)));
    }
    return parti;
  },
  // Vernissage: piano spesso 6 cm su telaio in tubolare quadro 35×35, gambe rientranti.
  vernissage({ l, p, h }) {
    const t = 0.035, gx = l / 2 - 0.18, gz = p / 2 - 0.12, g = h - 0.06;
    return [
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => P(box(t, g, t), M.nero, a * gx, g / 2, b * gz)),
      P(box(2 * gx, t, t), M.nero, 0, g - t / 2, -gz), P(box(2 * gx, t, t), M.nero, 0, g - t / 2, gz),
      P(box(t, t, 2 * gz), M.nero, -gx, g - t / 2, 0), P(box(t, t, 2 * gz), M.nero, gx, g - t / 2, 0),
      P(box(l, 0.06, p), M.laccato, 0, h - 0.03, 0),
    ];
  },
  // Meta: lamiera piegata e rivettata, impilabile; seduta e schienale sottili, gambe a lama.
  meta({ l, p, h }) {
    const s = 0.45;
    return [
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => P(box(0.03, s, 0.012), M.antracite, a * (l / 2 - 0.04), s / 2, b * (p / 2 - 0.04))),
      P(box(l - 0.04, 0.014, p - 0.03), M.antracite, 0, s, 0),
      P(box(l - 0.04, 0.17, 0.012), M.antracite, 0, h - 0.095, -p / 2 + 0.015, -0.12),
      ...[-1, 1].map(a => P(box(0.012, h - s, 0.025), M.antracite, a * (l / 2 - 0.04), (h + s) / 2 - 0.01, -p / 2 + 0.04, -0.1)),
    ];
  },
  // Bloom: piano quadrato a spigoli tondi su stelo sottile e base a disco.
  bloom({ l, p, h }) {
    return [P(cil(0.13, 0.13, 0.012, 24), M.laccato, 0, 0.006, 0), P(cil(0.012, 0.012, h - 0.02, 8), M.laccato, 0, (h - 0.02) / 2, 0), P(tondo(l, p, 0.02, 0.07), M.marmo, 0, h - 0.02, 0)];
  },
  // Board: piano in marmo sottile a lati leggermente curvi, quattro gambe affusolate appena aperte.
  board({ l, p, h }) {
    const g = h - 0.025, gamba = cil(0.02, 0.014, g, 10);
    return [
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => P(gamba, M.rovere, a * (l / 2 - 0.2), g / 2, b * (p / 2 - 0.13), b * 0.05, 0, -a * 0.05)),
      P(tondo(l, p, 0.025, 0.12), M.marmo, 0, g, 0),
    ];
  },
};

/** Tutti i pezzi dell'edificio in poche InstancedMesh. Restituisce il gruppo (da aggiungere alla scena). */
export function costruisciArredi(arredi, { tex } = {}) {
  materiali(tex);
  const gruppi = new Map();
  const mA = new T.Matrix4(), mP = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), uno = new T.Vector3(1, 1, 1), v = new T.Vector3();
  for (const a of arredi) {
    const c = CATALOGO[a.pezzo]; if (!c) continue;
    const parti = geo(`modello-${a.pezzo}`, () => MODELLI[c.modello](c.misure));
    mA.compose(v.set(a.x, a.y || 0, a.z), q.setFromEuler(e.set(0, a.ry || 0, 0)), uno);
    parti.forEach((p, i) => {
      const k = `${a.pezzo}:${i}`;
      if (!gruppi.has(k)) gruppi.set(k, { p, matrici: [] });
      mP.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, p.rz)), uno);
      gruppi.get(k).matrici.push(mA.clone().multiply(mP));
    });
  }
  const radice = new T.Group(); radice.name = 'arredi';
  for (const { p, matrici } of gruppi.values()) {
    const im = new T.InstancedMesh(p.g, p.m, matrici.length);
    matrici.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.arredo = true;
    radice.add(im);
  }
  return radice;
}

// L'involucro dell'edificio con la luce cotta: pavimenti in resina, muri in intonaco con battiscopa, soffitti con
// lucernari incassati, griglie di ripresa, binari con faretti. Ogni famiglia di superfici è una sola geometria
// (poche chiamate di disegno); la luce viene dalla lightmap (js/sala/luce.js, cotta in build) e i riflessi da
// un'environment map tenue. Niente luci in tempo reale, niente ombre dinamiche.
import * as T from '../../vendor/three.module.js';
import { uvLuce, CODIFICA, faretti, binari, normaleMuro, sottrai } from './luce.js';

const PI = Math.PI;
let ENV = null;   // l'ambiente per i riflessi, assegnato a mano ai materiali cotti (così vale il loro envMapIntensity)

/** Un fascio di quadrilateri da fondere in una sola BufferGeometry: posizione, normale, uv (metri/tile), uv1 (luce). */
export class Fascio {
  constructor() { this.p = []; this.n = []; this.uv = []; this.uv1 = []; this.i = []; }
  quad(v, n, uv, uv1) {
    const k = this.p.length / 3;
    // il fronte guarda la normale
    const e1 = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], e2 = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const dritto = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] >= 0;
    for (let j = 0; j < 4; j++) { this.p.push(...v[j]); this.n.push(...n); this.uv.push(...uv[j]); this.uv1.push(...(uv1 ? uv1[j] : [0, 0])); }
    if (dritto) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  geometria() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('uv1', new T.Float32BufferAttribute(this.uv1, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  get vuoto() { return !this.i.length; }
}

/** Materiale con la luce cotta: la lightmap porta tutta la luce diffusa; l'environment map solo i riflessi. */
export function materialeCotto(opz, luce, { riflessi = 1 } = {}) {
  const m = new T.MeshStandardMaterial({ ...opz, envMap: ENV, envMapIntensity: riflessi });
  if (luce) {
    m.lightMap = luce.mappa; m.lightMapIntensity = luce.intensita;
    // niente irradianza dall'ambiente (c'è già nella lightmap); i riflessi si spengono dove la luce è occlusa (alfa)
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#ifdef USE_LIGHTMAP\n radiance *= lightMapTexel.a * lightMapTexel.a;\n#endif'); };
    m.customProgramCacheKey = () => 'cotto';
  }
  return m;
}

/** Texture ripetibili delle superfici (images/sale), caricate in parallelo. */
export async function caricaTexture(renderer, telefono) {
  const loader = new T.TextureLoader(), aniso = Math.min(telefono ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const una = (nome, colore) => new Promise(ok => loader.load(`images/sale/${nome}.webp`, t => {
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = colore ? T.SRGBColorSpace : T.NoColorSpace; ok(t);
  }, undefined, () => ok(null)));
  const nomi = { intonaco: ['intonaco-colore', 1], intonacoN: ['intonaco-normale', 0], resina: [telefono ? 'resina-colore-512' : 'resina-colore', 1], resinaR: ['resina-ruvidezza', 0], resinaN: ['resina-normale', 0],
    legno: ['legno-colore', 1], legnoN: ['legno-normale', 0], marmo: ['marmo-colore', 1], pelleN: ['pelle-normale', 0], tessutoN: ['tessuto-normale', 0] };
  const voci = await Promise.all(Object.entries(nomi).map(async ([k, [n, c]]) => [k, await una(n, c)]));
  return Object.fromEntries(voci);
}

/** La lightmap cotta per questo edificio (sale/luce-<chiave>.webp). Se manca: null, e le sale usano solo l'ambiente. */
export function caricaLuce(at, esposizione = 1) {
  return new Promise(ok => new T.TextureLoader().load(`sale/luce-${at.chiave}.webp`, t => {
    t.colorSpace = T.SRGBColorSpace; t.channel = 1; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
    ok({ mappa: t, intensita: CODIFICA * PI * esposizione });
  }, undefined, () => ok(null)));
}

/** L'ambiente per i riflessi: una stanza bianca con un lucernario, generata qui (nessun file). */
export function ambiente(renderer) {
  const s = new T.Scene();
  const stanza = new T.Mesh(new T.BoxGeometry(20, 7, 20), new T.MeshBasicMaterial({ color: new T.Color(0.95, 0.94, 0.92), side: T.BackSide }));
  stanza.position.y = 3.5; s.add(stanza);
  const terra = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshBasicMaterial({ color: new T.Color(0.62, 0.60, 0.56) }));
  terra.rotation.x = -PI / 2; terra.position.y = 0.01; s.add(terra);
  const cielo = new T.Mesh(new T.PlaneGeometry(6, 9), new T.MeshBasicMaterial({ color: new T.Color(3.2, 3.25, 3.35) }));
  cielo.rotation.x = PI / 2; cielo.position.y = 6.95; s.add(cielo);
  // due pareti un po' più chiare (le stampe illuminate, la vetrata lontana)
  for (const [x, ry] of [[-9.95, PI / 2], [9.95, -PI / 2]]) { const p = new T.Mesh(new T.PlaneGeometry(14, 3), new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.97, 0.92) })); p.position.set(x, 2.4, 0); p.rotation.y = ry; s.add(p); }
  const pm = new T.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.035, 0.1, 50);
  pm.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  ENV = rt.texture;
  return rt.texture;
}

/** Riflessi del pavimento: per ogni sala una sonda cubica ripresa dal centro, ad altezza d'occhi, corretta sul volume
 *  della stanza (box projection): la resina riflette, sfocati, i muri, i lucernari e le stampe dove stanno davvero.
 *  Si riprende una volta all'apertura e di nuovo, con calma, quando le stampe della sala si sono caricate. */
export function sondeRiflessi({ renderer, scene, ed, pavimenti, materiale, telefono }) {
  const pm = new T.PMREMGenerator(renderer);
  const lato = telefono ? 128 : 256;
  const sonde = new Map();
  for (const mesh of pavimenti) {
    const a = ed.aree.find(x => x.id === mesh.userData.area); if (!a) continue;
    const centro = new T.Vector3((a.rect.x0 + a.rect.x1) / 2, 1.5, (a.rect.z0 + a.rect.z1) / 2);
    const rt = new T.WebGLCubeRenderTarget(lato, { type: T.HalfFloatType, generateMipmaps: false });
    const cam = new T.CubeCamera(0.1, 90, rt); cam.position.copy(centro);
    const u = { boxMin: { value: new T.Vector3(a.rect.x0, -0.1, a.rect.z0) }, boxMax: { value: new T.Vector3(a.rect.x1, a.altezza + 0.8, a.rect.z1) }, sonda: { value: centro } };
    const m = materiale.clone();
    const prima = materiale.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      prima?.(s, r);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMondo;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMondo = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMondo;\nuniform vec3 boxMin, boxMax, sonda;')
        .replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
          { vec3 d = normalize( reflectVec ); vec3 a = ( boxMax - vMondo ) / d, b = ( boxMin - vMondo ) / d; vec3 f = max( a, b );
            float t = min( min( f.x, f.y ), f.z ); reflectVec = vMondo + d * t - sonda; }`);
    };
    m.customProgramCacheKey = () => 'cotto-sonda';
    mesh.material = m;
    sonde.set(a.id, { cam, rt, m, mesh, fatta: 0 });
  }
  const riprendi = id => {
    const s = sonde.get(id); if (!s) return;
    const vis = s.mesh.visible; s.mesh.visible = false;
    s.cam.update(renderer, scene);
    s.mesh.visible = vis;
    const nuova = pm.fromCubemap(s.rt.texture);
    s.pm?.dispose(); s.pm = nuova; s.m.envMap = nuova.texture; s.m.needsUpdate = true; s.fatta++;
  };
  return { riprendi, tutte: () => { for (const id of sonde.keys()) riprendi(id); }, sonde };
}

/** Costruisce pavimenti, muri, battiscopa, soffitti, lucernari, griglie, binari e faretti. */
export function costruisciInvolucro({ ed, at, luce, tex, scene, telefono }) {
  const out = { pavimenti: [], materiali: {} };
  const uvL = (id, p) => { const c = at.mappa.get(id); return c ? uvLuce(at, c, { x: p[0], y: p[1], z: p[2] }) : [0, 0]; };
  const ripeti = (t, n) => { if (!t) return null; t = t.clone(); t.needsUpdate = true; t.repeat.set(n, n); return t; };

  // ---------- materiali ----------
  const M = out.materiali;
  M.muro = materialeCotto({ color: '#f4f2ee', roughness: 0.92, map: tex.intonaco, normalMap: tex.intonacoN, normalScale: new T.Vector2(0.22, 0.22) }, luce, { riflessi: 0.12 });
  M.battiscopa = materialeCotto({ color: '#e4e2dc', roughness: 0.6 }, luce, { riflessi: 0.25 });
  M.soffitto = materialeCotto({ color: '#efeeea', roughness: 0.95, map: tex.intonaco, normalMap: tex.intonacoN, normalScale: new T.Vector2(0.25, 0.25) }, luce, { riflessi: 0.08 });
  M.resina = materialeCotto({ color: '#dcd9d3', map: tex.resina, roughness: 0.62, roughnessMap: tex.resinaR, normalMap: tex.resinaN, normalScale: new T.Vector2(0.15, 0.15) }, luce, { riflessi: telefono ? 0.9 : 1.0 });
  M.griglia = materialeCotto({ color: '#cfccc6', roughness: 0.7, metalness: 0.2 }, luce, { riflessi: 0.6 });
  M.ferro = new T.MeshStandardMaterial({ color: '#1b1b1a', roughness: 0.42, metalness: 0.35 });
  M.lente = new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.93, 0.80).multiplyScalar(1.6) });
  M.bianco = new T.MeshStandardMaterial({ color: '#f1f0ec', roughness: 0.6 });

  // ---------- pavimenti: uno per area, ognuno con la sua sonda di riflessi ----------
  const perArea = new Map();
  for (const c of at.superfici.filter(c => c.tipo === 'pavimento')) {
    if (!perArea.has(c.area)) perArea.set(c.area, new Fascio());
    const r = { x0: c.o.x, x1: c.o.x + c.lu, z0: c.o.z, z1: c.o.z + c.lv };
    const v = [[r.x0, 0, r.z0], [r.x1, 0, r.z0], [r.x1, 0, r.z1], [r.x0, 0, r.z1]];
    perArea.get(c.area).quad(v, [0, 1, 0], v.map(p => [p[0] / 3.2, p[2] / 3.2]), v.map(p => uvL(c.id, p)));
  }
  for (const [id, f] of perArea) {
    const pavimento = new T.Mesh(f.geometria(), M.resina); pavimento.name = `pavimento:${id}`; pavimento.userData.area = id;
    scene.add(pavimento); out.pavimenti.push(pavimento);
  }

  // ---------- muri e battiscopa ----------
  const muri = new Fascio(), batt = new Fascio(), vetri = [];
  ed.muri.forEach((m, i) => {
    const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, lungoX = Math.abs(dx) > Math.abs(dz);
    if (m.vetrata) { vetri.push(m); return; }
    const id = `muro:${i}`, c = at.mappa.get(id), n = c ? [c.n.x, 0, c.n.z] : (() => { const q = normaleMuro(ed, m); return [q.x, 0, q.z]; })();
    const s0 = lungoX ? m.a.x : m.a.z, verso = Math.sign(lungoX ? dx : dz);
    const ap = (m.aperture || []).map(o => { const u = [(o.da - s0) * verso, (o.a - s0) * verso].sort((p, q) => p - q); return { da: u[0], a: u[1], h: o.h }; }).sort((p, q) => p.da - q.da);
    const P = (s, y, off = 0) => [m.a.x + ux * s + n[0] * off, y, m.a.z + uz * s + n[2] * off];
    const pezzo = (da, a, y0, y1) => {
      if (a - da < 0.01 || y1 - y0 < 0.01) return;
      const v = [P(da, y0), P(a, y0), P(a, y1), P(da, y1)];
      muri.quad(v, n, [[da / 2.4, y0 / 2.4], [a / 2.4, y0 / 2.4], [a / 2.4, y1 / 2.4], [da / 2.4, y1 / 2.4]], v.map(p => uvL(id, p)));
      if (y0 === 0) {
        // battiscopa a filo: 7 cm, sporge 1,2 cm; prende la luce del piede del muro
        const h = 0.07, o = 0.012, f = [P(da, 0, o), P(a, 0, o), P(a, h, o), P(da, h, o)];
        batt.quad(f, n, f.map(() => [0, 0]), f.map(p => uvL(id, [p[0] - n[0] * o, p[1], p[2] - n[2] * o])));
      }
    };
    let s = 0;
    for (const o of ap) { pezzo(s, o.da, 0, m.h); pezzo(o.da, o.a, o.h, m.h); s = o.a; }
    pezzo(s, len, 0, m.h);
  });
  const muriMesh = new T.Mesh(muri.geometria(), M.muro); muriMesh.name = 'muri'; scene.add(muriMesh);
  scene.add(Object.assign(new T.Mesh(batt.geometria(), M.battiscopa), { name: 'battiscopa' }));

  // la vetrata della hall: fuori è giorno pieno, montanti scuri
  for (const m of vetri) {
    const len = Math.hypot(m.b.x - m.a.x, m.b.z - m.a.z);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#f4f7f9'); gr.addColorStop(0.62, '#fbfbfa'); gr.addColorStop(0.66, '#d9d8d2'); gr.addColorStop(1, '#cfcdc6');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = '#262624'; for (let i = 0; i <= 12; i++) g.fillRect(i * (1024 / 12) - 3, 0, 6, 256); g.fillRect(0, 256 * 0.6, 1024, 4); g.fillRect(0, 0, 1024, 6); g.fillRect(0, 250, 1024, 6);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
    const p = new T.Mesh(new T.PlaneGeometry(len, m.h), new T.MeshBasicMaterial({ map: t, toneMapped: false, side: T.DoubleSide }));
    p.position.set((m.a.x + m.b.x) / 2, m.h / 2, (m.a.z + m.b.z) / 2); p.rotation.y = Math.atan2(-(m.b.z - m.a.z), m.b.x - m.a.x); scene.add(p);
  }

  // ---------- soffitti con il foro dei lucernari, pozzi di luce, diffusori ----------
  const sof = new Fascio(), pozzi = new Fascio(), diffusori = new Fascio(), griglie = new Fascio();
  for (const a of ed.aree) {
    const id = `sof:${a.id}`, y = a.altezza;
    let pezzi = [a.rect];
    for (const l of ed.lucernari) pezzi = pezzi.flatMap(r => sottrai(r, l.rect));
    for (const r of pezzi) {
      const v = [[r.x0, y, r.z0], [r.x1, y, r.z0], [r.x1, y, r.z1], [r.x0, y, r.z1]];
      sof.quad(v, [0, -1, 0], v.map(p => [p[0] / 3, p[2] / 3]), v.map(p => uvL(id, p)));
    }
    // griglie lineari di ripresa dell'aria, a un metro dai due muri lunghi
    const w = a.rect.x1 - a.rect.x0, d = a.rect.z1 - a.rect.z0, lungoX = w >= d, L = (lungoX ? w : d) * 0.55, larg = 0.07;
    for (const k of [-1, 1]) {
      const cx = (a.rect.x0 + a.rect.x1) / 2, cz = (a.rect.z0 + a.rect.z1) / 2;
      const off = (lungoX ? d : w) / 2 - 1.0;
      const r = lungoX ? { x0: cx - L / 2, x1: cx + L / 2, z0: cz + k * off - larg / 2, z1: cz + k * off + larg / 2 } : { x0: cx + k * off - larg / 2, x1: cx + k * off + larg / 2, z0: cz - L / 2, z1: cz + L / 2 };
      if (ed.lucernari.some(l => r.x0 < l.rect.x1 && l.rect.x0 < r.x1 && r.z0 < l.rect.z1 && l.rect.z0 < r.z1)) continue;
      const v = [[r.x0, y - 0.004, r.z0], [r.x1, y - 0.004, r.z0], [r.x1, y - 0.004, r.z1], [r.x0, y - 0.004, r.z1]];
      griglie.quad(v, [0, -1, 0], v.map(p => lungoX ? [(p[0] - r.x0) * 40, (p[2] - r.z0) / larg] : [(p[2] - r.z0) * 40, (p[0] - r.x0) / larg]), v.map(p => uvL(id, [p[0], y, p[2]])));
    }
  }
  for (const l of ed.lucernari) {
    const r = l.rect, y0 = l.y, y1 = l.y + 0.7;
    const lati = [[[r.x0, y0, r.z0], [r.x1, y0, r.z0], [r.x1, y1, r.z0], [r.x0, y1, r.z0], [0, 0, 1]], [[r.x1, y0, r.z1], [r.x0, y0, r.z1], [r.x0, y1, r.z1], [r.x1, y1, r.z1], [0, 0, -1]],
      [[r.x0, y0, r.z1], [r.x0, y0, r.z0], [r.x0, y1, r.z0], [r.x0, y1, r.z1], [1, 0, 0]], [[r.x1, y0, r.z0], [r.x1, y0, r.z1], [r.x1, y1, r.z1], [r.x1, y1, r.z0], [-1, 0, 0]]];
    for (const [a, b, c, d, n] of lati) pozzi.quad([a, b, c, d], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const w = r.x1 - r.x0, dd = r.z1 - r.z0, v = [[r.x0, y1, r.z0], [r.x1, y1, r.z0], [r.x1, y1, r.z1], [r.x0, y1, r.z1]];
    diffusori.quad(v, [0, -1, 0], [[0, 0], [w / 1.2, 0], [w / 1.2, dd / 1.2], [0, dd / 1.2]]);
  }
  scene.add(Object.assign(new T.Mesh(sof.geometria(), M.soffitto), { name: 'soffitti' }));
  if (!griglie.vuoto) {
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; const g = cv.getContext('2d');
    g.fillStyle = '#d8d5cf'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#3a3936'; g.fillRect(2, 3, 9, 10);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter;
    M.griglia.map = t;
    scene.add(Object.assign(new T.Mesh(griglie.geometria(), M.griglia), { name: 'griglie' }));
  }
  // il pozzo: intonaco che sale verso la luce (più chiaro in alto); il diffusore: vetro satinato a riquadri
  const pozzoTex = (() => { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, '#b9b6b0'); gr.addColorStop(1, '#fbfaf8'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t; })();
  scene.add(Object.assign(new T.Mesh(pozzi.geometria(), new T.MeshBasicMaterial({ map: pozzoTex, side: T.DoubleSide })), { name: 'pozzi' }));
  const diffTex = (() => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 90); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#eef0f2'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#a9a8a4'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 0, 3, 128);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const diffMat = new T.MeshBasicMaterial({ map: diffTex, color: new T.Color(1, 1, 1).multiplyScalar(1.35) });
  scene.add(Object.assign(new T.Mesh(diffusori.geometria(), diffMat), { name: 'lucernari' }));

  // ---------- binari e faretti (neri, come le soglie) ----------
  const bin = binari(ed), far = faretti(ed);
  if (bin.length) {
    const g = new T.BoxGeometry(1, 0.035, 0.04), im = new T.InstancedMesh(g, M.ferro, bin.length), mm = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    bin.forEach((b, i) => { const len = Math.hypot(b.b.x - b.a.x, b.b.z - b.a.z); mm.compose(new T.Vector3((b.a.x + b.b.x) / 2, b.y - 0.018, (b.a.z + b.b.z) / 2), q.setFromEuler(e.set(0, Math.atan2(-(b.b.z - b.a.z), b.b.x - b.a.x), 0)), new T.Vector3(len, 1, 1)); im.setMatrixAt(i, mm); });
    im.computeBoundingSphere(); im.name = 'binari'; scene.add(im);
  }
  if (far.length) {
    // corpo cilindrico orientato verso la stampa, stelo verticale fino al binario, lente calda
    const corpo = new T.CylinderGeometry(0.048, 0.042, 0.17, 16); corpo.rotateX(PI / 2);
    const stelo = new T.CylinderGeometry(0.01, 0.01, 1, 6);
    const lente = new T.CircleGeometry(0.036, 16);
    const ic = new T.InstancedMesh(corpo, M.ferro, far.length), is = new T.InstancedMesh(stelo, M.ferro, far.length), il = new T.InstancedMesh(lente, M.lente, far.length);
    const o = new T.Object3D();
    far.forEach((f, i) => {
      const a = ed.aree.find(x => x.id === f.area);
      o.position.set(f.x, f.y, f.z); o.lookAt(f.mira.x, f.mira.y, f.mira.z); o.updateMatrix(); ic.setMatrixAt(i, o.matrix);
      o.translateZ(0.086); o.updateMatrix(); il.setMatrixAt(i, o.matrix);
      const h = a.altezza - f.y; o.position.set(f.x, f.y + h / 2, f.z); o.rotation.set(0, 0, 0); o.scale.set(1, h, 1); o.updateMatrix(); is.setMatrixAt(i, o.matrix); o.scale.set(1, 1, 1);
    });
    for (const m of [ic, is, il]) { m.computeBoundingSphere(); scene.add(m); }
    ic.name = 'faretti';
  }
  return out;
}

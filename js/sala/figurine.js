// Figurine di gesso (direzione «Plastico»): tutte bianche, un solo colore personale sulla sciarpa,
// niente volto. Il rosso lacca è riservato all'autore e non si può scegliere.
import * as T from '../../vendor/three.module.js';

export const ROSSO_AUTORE = '#c2321c';
// Gli stessi colori che il database già accetta per «outfit»: nessuna modifica allo schema.
export const COLORI_FIGURINA = ['#31546b', '#3e6555', '#cc754b', '#793a57', '#20242c', '#eee9df'];
export const coloreFigurina = (avatar, autore = false) => autore ? ROSSO_AUTORE : (COLORI_FIGURINA.includes(avatar?.outfit) ? avatar.outfit : COLORI_FIGURINA[0]);

let condivise;
function geometrie() {
  if (condivise) return condivise;
  const profilo = [[0, 0], [0.23, 0], [0.24, 0.05], [0.2, 0.55], [0.17, 0.95], [0.21, 1.12], [0.2, 1.2], [0.08, 1.26], [0.06, 1.3], [0, 1.3]].map(([x, y]) => new T.Vector2(x, y));
  const ombra = document.createElement('canvas'); ombra.width = ombra.height = 64;
  const g = ombra.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,.22)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  condivise = {
    corpo: new T.LatheGeometry(profilo, 20), testa: new T.SphereGeometry(0.13, 18, 12),
    capelli: new T.SphereGeometry(0.137, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    sciarpa: new T.CylinderGeometry(0.205, 0.215, 0.09, 20, 1, true), braccio: new T.CapsuleGeometry(0.045, 0.5, 4, 8),
    anello: new T.RingGeometry(0.34, 0.4, 36), piano: new T.PlaneGeometry(0.9, 0.9),
    gesso: new T.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.85 }), grigio: new T.MeshStandardMaterial({ color: '#cbc6bd', roughness: 0.85 }),
    ombra: new T.MeshBasicMaterial({ map: new T.CanvasTexture(ombra), transparent: true, depthWrite: false }),
    rosso: new T.MeshBasicMaterial({ color: ROSSO_AUTORE }),
  };
  return condivise;
}

function targhetta(nome, autore) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 96;
  g.font = '600 44px system-ui, sans-serif'; const w = Math.min(500, g.measureText(nome).width + 40);
  g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect((512 - w) / 2, 14, w, 68);
  g.fillStyle = autore ? ROSSO_AUTORE : '#121212'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nome, 256, 49, 480);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.1, 0.21, 1); s.position.y = 1.86; s.renderOrder = 10; s.name = 'targhetta';
  return s;
}

/** Una figurina. `trasparente` per la propria, vista di spalle. */
export function creaFigurina({ colore, nome = '', autore = false, trasparente = false } = {}) {
  const G = geometrie(), root = new T.Group(), materiali = [];
  const mat = m => { if (!trasparente) return m; const c = m.clone(); c.transparent = true; c.opacity = 0.45; materiali.push(c); return c; };
  const accento = new T.MeshStandardMaterial({ color: autore ? ROSSO_AUTORE : colore || COLORI_FIGURINA[0], roughness: 0.8 }); materiali.push(accento);
  const add = (geo, m, y = 0) => { const x = new T.Mesh(geo, m); x.position.y = y; root.add(x); return x; };
  add(G.corpo, mat(G.gesso)); add(G.testa, mat(G.gesso), 1.43);
  const cap = add(G.capelli, mat(G.grigio), 1.445); cap.rotation.x = -0.25;
  add(G.sciarpa, trasparente ? mat(accento) : accento, 1.12);
  const braccio = add(G.braccio, mat(G.gesso), 1.38); braccio.position.x = 0.24; braccio.rotation.z = -0.35; braccio.visible = false; braccio.name = 'saluto';
  if (autore) { const a = add(G.anello, G.rosso, 0.006); a.rotation.x = -Math.PI / 2; }
  const o = add(G.piano, G.ombra, 0.004); o.rotation.x = -Math.PI / 2;
  let tag = null;
  if (nome) { tag = targhetta(nome, autore); root.add(tag); }
  root.scale.setScalar(0.9);                     // più piccole del vero: comandano le stampe
  root.userData.figurina = true;
  root.userData.animate = (dt, time, passo = 0, saluta = false) => { braccio.visible = !!saluta; root.children[0].rotation.z = passo ? Math.sin(time / 90) * 0.03 : 0; return !!passo; };
  root.userData.dispose = () => { for (const m of materiali) m.dispose(); if (tag) { tag.material.map.dispose(); tag.material.dispose(); } };
  return root;
}

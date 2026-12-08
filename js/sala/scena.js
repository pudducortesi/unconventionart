// L'edificio delle sale, linguaggio «Carta bianca» + «Plastico»: muri bianchi come il fondo delle foto,
// pavimento in resina chiara, luce zenitale dai lucernari, stampe a filo senza cornice, soglie nere con
// autore e serie, persone come figurine di gesso.
// Riusa del motore esistente: createControls (tastiera, trascinamento, tocchi, joystick), createArtStream
// (texture caricate e rilasciate in streaming), gli Incontri (social-space) con le figurine.
import * as T from '../../vendor/three.module.js';
import { createControls } from '../museum/controls.js';
import { createArtStream } from '../museum/streaming.js';
import { progettaEdificio, areaDi, percorribile, avvicina, percorso, passo, davanti, crediti, contiene } from './edificio.js';
import { creaFigurina, coloreFigurina } from './figurine.js';
import { disegnaPianta } from './pianta.js';
import { creaVisore } from './visore.js';
import { costruisciArredi } from './arredi-3d.js';
import { elencoArredi } from './arredi.js';

const $ = s => document.querySelector(s);
const COLORE = { carta: '#ffffff', muroLato: '#f6f5f2', soffitto: '#e9e8e4', pigmento: '#121211', resina: '#e2dfd9', gesso: '#f2f1ee' };

export async function apriSale({ dati, entry, annuncia }) {
  const telefono = matchMedia('(pointer:coarse)').matches || innerWidth < 900;
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  const ed = progettaEdificio(dati);
  if (!ed.posti.length) throw Error('Nessuna opera nelle sale');
  try { await Promise.race([Promise.all([document.fonts.load('700 80px Shoulders'), document.fonts.load('400 40px Instrument')]), new Promise(r => setTimeout(r, 1500))]); } catch {}

  const canvas = $('#scena');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, telefono ? 2 : 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  scene.background = new T.Color(COLORE.carta);
  scene.fog = new T.Fog(COLORE.carta, 48, 120);
  const camera = new T.PerspectiveCamera(telefono ? 68 : 52, 1, 0.1, 160);
  scene.add(new T.HemisphereLight('#ffffff', '#d6d1c8', 2.4));
  const sole = new T.DirectionalLight('#ffffff', 1.0); sole.position.set(-2, 8, 3); scene.add(sole);
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  // ---------- materiali: colori piatti, la luce è dipinta (gradienti morbidi), niente calcoli costosi ----------
  const tela = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = maxAniso; return t; };
  const base = (color, extra = {}) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, ...extra });
  const M = {
    muroZ: base(COLORE.carta), muroX: base(COLORE.muroLato), soffitto: base(COLORE.soffitto), nero: base(COLORE.pigmento),
    lucernario: base('#ffffff'),
    vetro: new T.MeshBasicMaterial({ map: tela(512, 128, (g, w, h) => { g.fillStyle = '#e6e9ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2b2a'; for (let i = 0; i <= 8; i++) g.fillRect(i * (w / 8) - 2, 0, 4, h); g.fillRect(0, h * 0.78, w, 3); }), side: T.DoubleSide }),
    resina: new T.MeshBasicMaterial({ map: tela(512, 512, (g, w, h) => {
      // resina cementizia: un fondo caldo e una grana fine, appena visibile
      g.fillStyle = COLORE.resina; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { const r = 30 + Math.random() * 90, x = Math.random() * w, y = Math.random() * h, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${0.05 + Math.random() * 0.05})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '110,100,85'},${0.04 + Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 1.2, 1.2); }
    }) }),
    pozza: new T.MeshBasicMaterial({ map: tela(64, 64, (g, w, h) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false }),
    ao: new T.MeshBasicMaterial({ map: tela(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,50,40,.10)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, side: T.DoubleSide }),
    aoAlto: new T.MeshBasicMaterial({ map: tela(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(60,50,40,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, side: T.DoubleSide }),
    ombra: new T.MeshBasicMaterial({ map: tela(128, 128, (g, w, h) => { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetX = 1000; g.fillRect(34 - 1000, 34, w - 68, h - 68); }), transparent: true, depthWrite: false, opacity: 0.45 }),
    ombraTerra: new T.MeshBasicMaterial({ map: tela(64, 64, (g, w, h) => { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 10; g.shadowOffsetX = 1000; g.fillRect(14 - 1000, 14, w - 28, h - 28); }), transparent: true, depthWrite: false, opacity: 0.35 }),
    bianco: new T.MeshLambertMaterial({ color: '#f4f3f0' }),
  };
  M.resina.map.wrapS = M.resina.map.wrapT = T.RepeatWrapping;
  const piano = (w, h, mat, pos, rot, padre = scene) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(...rot); padre.add(m); return m; };
  const scatola = (w, h, d, mat, pos) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(...pos); scene.add(m); return m; };
  const pavimenti = [];

  // ---------- pavimenti, soffitti, lucernari ----------
  const pavimento = (r, mat, y = 0) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    let m = mat;
    if (mat === M.resina) { m = mat.clone(); m.map = mat.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(w / 4, d / 4); }
    const p = piano(w, d, m, [(r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2], [-Math.PI / 2, 0, 0]); pavimenti.push(p); return p;
  };
  for (const a of ed.aree) {
    pavimento(a.rect, M.resina);
    const w = a.rect.x1 - a.rect.x0, d = a.rect.z1 - a.rect.z0, cx = (a.rect.x0 + a.rect.x1) / 2, cz = (a.rect.z0 + a.rect.z1) / 2;
    piano(w, d, M.soffitto, [cx, a.altezza, cz], [Math.PI / 2, 0, 0]);
  }
  for (const g of ed.passaggi) pavimento(g.rect, M.resina, 0.001);
  for (const l of ed.lucernari) {
    const w = l.rect.x1 - l.rect.x0, d = l.rect.z1 - l.rect.z0, cx = (l.rect.x0 + l.rect.x1) / 2, cz = (l.rect.z0 + l.rect.z1) / 2;
    piano(w, d, M.lucernario, [cx, l.y - 0.02, cz], [Math.PI / 2, 0, 0]);
    // la luce che cade dall'alto: una pozza chiara sul pavimento
    piano(w + 4, d + 4, M.pozza, [cx, 0.006, cz], [-Math.PI / 2, 0, 0]);
  }

  // ---------- muri: pezzi pieni tra i varchi, architravi sopra ----------
  for (const m of ed.muri) {
    const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, len = Math.hypot(dx, dz), lungoX = Math.abs(dx) > Math.abs(dz);
    const ux = dx / len, uz = dz / len, ry = Math.atan2(-uz, ux);
    const mat = m.vetrata ? M.vetro : lungoX ? M.muroZ : M.muroX;
    const s0 = lungoX ? m.a.x : m.a.z, verso = Math.sign(lungoX ? dx : dz);
    const ap = (m.aperture || []).map(o => { const u = [(o.da - s0) * verso, (o.a - s0) * verso].sort((p, q) => p - q); return { da: u[0], a: u[1], h: o.h }; }).sort((p, q) => p.da - q.da);
    const pezzo = (da, a, y0, y1) => {
      if (a - da < 0.01 || y1 - y0 < 0.01) return;
      const c = (da + a) / 2, x = m.a.x + ux * c, z = m.a.z + uz * c;
      piano(a - da, y1 - y0, mat, [x, (y0 + y1) / 2, z], [0, ry, 0]);
      if (y0 === 0 && !m.vetrata) for (const k of [-1, 1]) {
        piano(a - da, 0.4, M.ao, [x - uz * k * 0.006, 0.2, z + ux * k * 0.006], [0, ry, 0]);
        piano(a - da, 0.5, M.aoAlto, [x - uz * k * 0.006, m.h - 0.25, z + ux * k * 0.006], [0, ry, 0]);
      }
    };
    let s = 0;
    for (const o of ap) { pezzo(s, o.da, 0, m.h); pezzo(o.da, o.a, o.h, m.h); s = o.a; }
    pezzo(s, len, 0, m.h);
  }
  for (const t of ed.tinte) {
    const mat = base(t.colore), tx = Math.cos(t.ry), tz = -Math.sin(t.ry);
    if (!t.porta) { piano(t.w, t.h, mat, [t.x, t.h / 2, t.z], [0, t.ry, 0]); continue; }
    // la parete della porta: due campiture e l'architrave, il varco resta libero
    const lato = (t.w - t.porta.w) / 2, off = (t.porta.w + lato) / 2;
    for (const k of [-1, 1]) piano(lato, t.h, mat, [t.x + tx * k * off, t.h / 2, t.z + tz * k * off], [0, t.ry, 0]);
    piano(t.porta.w, t.h - t.porta.h, mat, [t.x, (t.h + t.porta.h) / 2, t.z], [0, t.ry, 0]);
  }

  // ---------- scritte: soglie nere, nome dello spazio, indice delle sale, testi di sala ----------
  const scrivi = (w, h, fn, trasparente = false, pxm = 220) => {
    // pixel per metro: le scritte piccole (cartellini, testi di sala) hanno più definizione
    const k = Math.min(pxm * (telefono ? 0.8 : 1), 2048 / Math.max(w, h)), tex = tela(Math.round(w * k), Math.round(h * k), (g, W, H) => fn(g, W, H, k));
    // alphaTest alto solo dove c'è un varco (soglie); le scritte restano morbide
    return new T.MeshBasicMaterial({ map: tex, transparent: !!trasparente, alphaTest: trasparente === 'varco' ? 0.5 : trasparente ? 0.01 : 0, depthWrite: trasparente !== true, side: T.FrontSide });
  };
  const adatta = (g, t, font, max) => { let size = parseFloat(font.match(/(\d+(?:\.\d+)?)px/)[1]); while (size > 6) { g.font = font.replace(/\d+(?:\.\d+)?px/, `${size}px`); if (g.measureText(t).width <= max) break; size *= 0.92; } };
  for (const s of ed.soglie) {
    const nx = Math.sin(s.ry), nz = Math.cos(s.ry), tx = Math.cos(s.ry), tz = -Math.sin(s.ry);
    const mat = scrivi(s.w, s.h, (g, W, H, k) => {
      g.fillStyle = COLORE.pigmento; g.fillRect(0, 0, W, H);
      const pw = s.porta.w * k, ph = s.porta.h * k, px = (W - pw) / 2, py = H - ph;
      if (s.chiusa) {
        g.fillStyle = '#e4e1db'; g.fillRect(px, py, pw, ph);
        g.fillStyle = '#cdc9c1'; g.fillRect(px + pw / 2 - 1, py, 2, ph);
        g.fillStyle = '#bdb8af'; g.fillRect(px + pw / 2 - 0.16 * k, py + ph * 0.48, 0.05 * k, 0.3 * k); g.fillRect(px + pw / 2 + 0.11 * k, py + ph * 0.48, 0.05 * k, 0.3 * k);
      } else g.clearRect(px, py, pw, ph);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const spazio = py, nome = s.autore.toUpperCase();
      adatta(g, nome, `700 ${Math.min(spazio * 0.42, (s.sottile ? 0.55 : 0.8) * k)}px Shoulders, sans-serif`, W * 0.86);
      g.fillText(nome, W / 2, spazio * 0.56);
      adatta(g, s.serie, `400 ${0.2 * k}px Instrument, sans-serif`, W * 0.86);
      g.fillStyle = '#d9d7d2'; g.fillText(s.serie, W / 2, spazio * 0.56 + 0.36 * k);
    }, s.chiusa ? false : 'varco');
    const pannello = piano(s.w, s.h, mat, [s.x + nx * 0.012, s.h / 2, s.z + nz * 0.012], [0, s.ry, 0]);
    pannello.userData.foro = !s.chiusa;   // il varco è trasparente: i tocchi passano
    if (s.chiusa || !s.profondita) continue;
    // il passaggio nero: lati e cielino, poi la cornice nera sul lato della sala
    const p = s.profondita, cx = s.x - nx * p / 2, cz = s.z - nz * p / 2;
    for (const k of [-1, 1]) piano(p, s.porta.h, M.nero, [cx + tx * k * s.porta.w / 2, s.porta.h / 2, cz + tz * k * s.porta.w / 2], [0, s.ry + Math.PI / 2, 0]);
    piano(s.porta.w, p, M.nero, [cx, s.porta.h, cz], [0, 0, 0]).rotation.set(Math.PI / 2, s.ry, 0, 'YXZ');
    if (!s.sottile) pavimenti.push(piano(s.porta.w, p + 0.02, M.nero, [cx, 0.004, cz], [0, 0, 0]));
    if (!s.sottile) pavimenti[pavimenti.length - 1].rotation.set(-Math.PI / 2, s.ry, 0, 'YXZ');
    const fw = s.porta.w + 0.8, fh = s.porta.h + 0.4;
    const cornice = scrivi(fw, fh, (g, W, H, k) => { g.fillStyle = COLORE.pigmento; g.fillRect(0, 0, W, H); g.clearRect(0.4 * k, 0.4 * k, W - 0.8 * k, H - 0.4 * k); }, 'varco');
    piano(fw, fh, cornice, [s.x - nx * (p + 0.012), fh / 2, s.z - nz * (p + 0.012)], [0, s.ry + Math.PI, 0]).userData.foro = true;
  }
  for (const t of ed.testi) {
    const mat = scrivi(t.w, t.h, (g, W, H, k) => {
      g.textBaseline = 'alphabetic';
      if (t.tipo === 'nome') {
        g.fillStyle = COLORE.pigmento; g.textAlign = 'left';
        adatta(g, 'UNCONVENTIONART', `700 ${H * 0.62}px Shoulders, sans-serif`, W * 0.98);
        const grande = g.font; g.font = `700 ${H * 0.2}px Shoulders, sans-serif`; g.fillText('WE ARE', 0, H * 0.24);
        g.font = grande; g.fillText('UNCONVENTIONART', 0, H * 0.92, W * 0.98);
        return;
      }
      g.fillStyle = COLORE.pigmento; g.textAlign = 'left';
      let y = 0;
      for (const r of t.righe) {
        const size = ({ titolo: 0.34, piccolo: 0.075, nota: 0.11, grigio: 0.12 }[r.f] ?? 0.12) * (t.scala || 1);
        y += size * k * 1.35;
        g.font = r.f === 'titolo' ? `700 ${size * k}px Shoulders, sans-serif` : `${r.f === 'nota' ? 700 : 400} ${size * k}px Instrument, sans-serif`;
        g.fillStyle = r.f === 'grigio' || r.f === 'piccolo' ? '#6b6964' : COLORE.pigmento;
        if (r.t) g.fillText(r.f === 'titolo' ? r.t.toUpperCase() : r.t, 0, y, W);
        if (r.f === 'titolo') y += 0.06 * k;
      }
    }, true, t.tipo === 'nome' ? 220 : 500);
    const nx = Math.sin(t.ry), nz = Math.cos(t.ry);
    piano(t.w, t.h, mat, [t.x + nx * 0.01, t.y, t.z + nz * 0.01], [0, t.ry, 0]);
  }

  // ---------- arredi: pezzi del gruppo Alivar in scala vera, modelli semplificati «ispirati a»; ombra morbida a terra ----------
  for (const a of ed.arredi) {
    const ombra = a.pezzo === 'meta' ? 0.25 : 0.4;
    piano(a.w + ombra, a.d + ombra, M.ombraTerra, [a.x, (a.y || 0) + 0.008, a.z], [-Math.PI / 2, 0, 0]);
    if (a.tipo === 'pedana') scatola(a.w, a.h, a.d, M.bianco, [a.x, a.h / 2, a.z]);
    if (a.cataloghi) [[-0.4, -0.1, 0.4, '#121211'], [-0.05, 0.25, -0.3, '#f7f6f3'], [0.3, -0.2, 0.9, '#c9c3b8']].forEach(([dx, dz, r, c], i) => {
      const m = scatola(0.24, 0.025 + (i % 2) * 0.015, 0.32, new T.MeshLambertMaterial({ color: c }), [a.x + dx, a.h + 0.02, a.z + dz]); m.rotation.y = r;
    });
  }
  scene.add(costruisciArredi(ed.arredi.filter(a => a.tipo === 'pezzo')));

  // ---------- le stampe: a filo, staccate 4 cm dal muro; il bianco della foto è il bianco del muro ----------
  const posti = ed.posti;
  const cliccabili = [];
  for (const [i, p] of posti.entries()) {
    const g = new T.Group();
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.ry;
    const ombra = new T.Mesh(new T.PlaneGeometry(p.w * 1.28, p.h * 1.28), M.ombra); ombra.position.set(0.03, -0.04, -0.02); g.add(ombra);
    const sfondo = Math.abs(Math.sin(p.ry)) > 0.5 ? COLORE.muroLato : COLORE.carta;
    const foto = new T.Mesh(new T.PlaneGeometry(p.w, p.h), new T.MeshBasicMaterial({ color: COLORE.gesso, toneMapped: false }));
    foto.userData = { posto: i, sfondo }; g.add(foto); cliccabili.push(foto);
    scene.add(g); p.foto = foto; p.gruppo = g;
  }
  // sul tavolo dei Provini, alcune stampe sciolte: condividono il materiale dei provini a parete,
  // quindi si vedono quando quelle sono caricate e non scaricano nulla in più
  for (const a of ed.arredi.filter(x => x.stampe)) {
    const sala = ed.aree.find(x => x.id === a.area), scelte = (sala?.posti || []).slice(0, a.stampe).map(i => posti[i]);
    scelte.forEach((p, k) => {
      const col = k % 4, riga = Math.floor(k / 4), lato = 0.3, w = p.w >= p.h ? lato : lato * p.w / p.h, h = p.w >= p.h ? lato * p.h / p.w : lato;
      const m = piano(w, h, p.foto.material, [a.x - a.w / 2 + 0.45 + col * (a.w - 0.9) / 3, a.h + 0.004, a.z + (riga ? 0.24 : -0.24)], [-Math.PI / 2, 0, (k % 3 - 1) * 0.06]);
      m.userData.foro = true;
    });
  }
  const cartellino = p => {
    // il cartellino a parete accanto alla stampa (le piccole dei Provini non ce l'hanno: c'è il testo di sala)
    if (p.piccola || p.etichetta) return;
    const o = dati.opere[p.opera], area = ed.aree.find(a => a.id === p.area), num = area?.posti.indexOf(p.indice);
    const righe = [o.autoreNome || '', o.titolo + (num >= 0 && !p.copertina ? `  ·  ${num + 1}` : ''), o.tecnica || '', ...crediti(o).slice(1)];
    const mat = scrivi(0.42, 0.26, (g, W, H, k) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.textBaseline = 'top'; g.textAlign = 'left';
      g.fillStyle = COLORE.pigmento; g.font = `700 ${0.034 * k}px Shoulders, sans-serif`; g.fillText((righe[0] || '').toUpperCase(), 0.02 * k, 0.02 * k, W - 0.04 * k);
      g.font = `400 ${0.024 * k}px Instrument, sans-serif`; g.fillText(righe[1], 0.02 * k, 0.07 * k, W - 0.04 * k);
      g.fillStyle = '#6b6964'; g.font = `400 ${0.019 * k}px Instrument, sans-serif`;
      righe.slice(2).forEach((r, j) => g.fillText(r, 0.02 * k, (0.11 + j * 0.03) * k, W - 0.04 * k));
    }, false, 1400);
    mat.map.anisotropy = maxAniso;
    const e = new T.Mesh(new T.PlaneGeometry(0.42, 0.26), mat);
    e.position.set(p.w / 2 + 0.42, 1.3 - p.y, 0.0); p.gruppo.add(e); p.etichetta = e;
  };
  const via = p => { if (!p.etichetta) return; p.gruppo.remove(p.etichetta); p.etichetta.material.map.dispose(); p.etichetta.material.dispose(); p.etichetta.geometry.dispose(); p.etichetta = null; };
  const loader = new T.TextureLoader();
  const sorgente = (p, misura) => `opere/img/${dati.opere[p.opera].slug}-${misura}.webp`;
  const misuraDi = p => p.piccola ? 320 : p.copertina ? (telefono ? 768 : 1536) : (telefono ? 768 : 1536);
  const carica = url => new Promise((ok, ko) => loader.load(url, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = maxAniso; ok(t); }, undefined, ko));
  // Due code: le stampe grandi (poche, a 768/1536) e i provini (piccoli, a 320 px: tutto il foglio di contatti
  // resta visibile con meno di 2 MB). Ogni coda carica attorno al punto guardato e rilascia ciò che si allontana.
  const coda = (filtro, opzioni) => {
    const indici = posti.map((p, i) => filtro(p) ? i : -1).filter(i => i >= 0), locale = new Map(indici.map((g, l) => [g, l]));
    const s = createArtStream({
      slots: indici.map(i => posti[i]), concurrency: 2, ...opzioni,
      load: p => carica(sorgente(p, misuraDi(p))),
      mount: (t, l) => { const p = posti[indici[l]], m = p.foto.material; p.montata = t; m.map = t; m.color.set(p.foto.userData.sfondo); m.needsUpdate = true; cartellino(p); sveglia(); },
      unmount: (t, l) => {
        const p = posti[indici[l]], m = p.foto.material;
        // anche la versione grande caricata davanti all'opera se ne va con la sua stampa
        if (p.montata === t) { if (m.map && m.map !== t) m.map.dispose(); m.map = null; m.color.set(COLORE.gesso); m.needsUpdate = true; p.montata = null; via(p); }
        t?.dispose?.(); sveglia();
      },
      onError: () => annuncia('Una fotografia non è disponibile. La visita continua.'),
    });
    return { update: (f, { selected = -1, force = false } = {}) => s.update(f, { selected: locale.get(selected) ?? -1, force }) };
  };
  const code = [coda(p => !p.piccola, { limit: telefono ? 10 : 16, radius: 26 }), coda(p => p.piccola, { limit: telefono ? 40 : 70, radius: 13 })];
  const stream = { update: (f, o) => code.forEach(c => c.update(f, o)) };

  // ---------- la propria figurina ----------
  const autoriAccount = dati.account || [];
  let mioAvatar = null; try { mioAvatar = JSON.parse(localStorage.getItem('ua-avatar-draft') || 'null'); } catch {}
  let io = creaFigurina({ colore: coloreFigurina(mioAvatar), trasparente: true }); scene.add(io);
  const rifaiFigurina = (avatar, autore = false) => { const p = io.position.clone(), r = io.rotation.y; scene.remove(io); io.userData.dispose(); io = creaFigurina({ colore: coloreFigurina(avatar, autore), autore, trasparente: true }); io.position.copy(p); io.rotation.y = r; scene.add(io); sveglia(); };

  // ---------- stato della visita ----------
  const pos = { x: ed.ingresso.x, z: ed.ingresso.z };
  let yaw = ed.ingresso.yaw, beccheggio = 0, modo = 'sala', scelto = -1, area = areaDi(ed, pos);
  let tappe = [], incastri = 0, volo = null, W = 1, H = 1, frame = 0, ultimo = 0, socialController = null;
  const occhio = new T.Vector3(), mira = new T.Vector3();
  // le texture si caricano attorno a ciò che si guarda; dall'ingresso anche la prima opera in asse
  const fuoco = () => modo === 'opera' && scelto >= 0 ? { x: posti[scelto].x, z: posti[scelto].z } : { x: pos.x - Math.sin(yaw) * 6, z: pos.z - Math.cos(yaw) * 6 };
  const tenuta = () => modo === 'opera' ? scelto : area && ['hall', 'promenade'].includes(area.id) ? ed.asse : (area?.posti?.[0] ?? -1);

  function vistaSala(o = occhio, m = mira) {
    // alle spalle della propria figurina: si vede chi c'è, ma l'occhio va alle stampe. Mai oltre un muro.
    const dist = telefono ? 3.6 : 3.8, alto = telefono ? 2.65 : 2.5;
    let d = dist;
    const qui = areaDi(ed, pos);
    for (; d > 0.5; d -= 0.2) { const q = { x: pos.x + Math.sin(yaw) * d, z: pos.z + Math.cos(yaw) * d }; if (qui ? contiene(qui.rect, q, 0.25) || (qui.tipo === 'hall' || qui.tipo === 'promenade') && ed.passaggi.some(g => contiene(g.rect, q)) : true) break; }
    o.set(pos.x + Math.sin(yaw) * d, alto - (dist - d) * 0.15, pos.z + Math.cos(yaw) * d);
    m.set(pos.x - Math.sin(yaw) * 8, (telefono ? 1.75 : 1.85) + beccheggio * 8, pos.z - Math.cos(yaw) * 8);
    io.visible = d > 1.2 && modo === 'sala';
  }
  function vistaOpera(i, o = occhio, m = mira) {
    const v = davanti(posti[i], { fov: camera.fov, aspetto: W / H });
    o.set(v.x, v.y, v.z); m.set(v.guarda.x, v.guarda.y, v.guarda.z);
  }
  function passa(verso, fatto) {
    const da = { o: occhio.clone(), m: mira.clone() };
    const a = { o: new T.Vector3(), m: new T.Vector3() }; verso(a.o, a.m);
    if (calma.matches) { occhio.copy(a.o); mira.copy(a.m); fatto?.(); sveglia(); return; }
    volo = { da, a, t: 0, fatto }; sveglia();
  }
  const velo = (fn) => { const v = $('#velo'); v.classList.add('su'); fn(); setTimeout(() => v.classList.remove('su'), calma.matches ? 0 : 260); };
  const nomeArea = a => !a ? '' : a.capitolo ? a.capitolo.autoreNome : a.nome;
  const sottotitoloArea = a => {
    if (!a) return '';
    if (a.capitolo) return `${a.capitolo.serie ? `${a.capitolo.numero} · ${a.capitolo.serie}` : `Capitolo ${a.capitolo.numero}`} · ${a.posti.length} opere`;
    if (a.tipo === 'provini') return `${a.posti.length} fotografie`;
    if (a.tipo === 'incontri') return 'Inaugurazioni e visite insieme, su invito';
    if (a.tipo === 'hall') return 'Tocca il pavimento per camminare, una stampa per guardarla';
    return 'Le sale si aprono ai lati; in fondo, in asse, il Capitolo I';
  };
  function barra() {
    const b = $('#didascalia'); b.replaceChildren();
    if (modo === 'opera') {
      const p = posti[scelto], o = dati.opere[p.opera], a = ed.aree.find(x => x.id === p.area), k = a?.posti.indexOf(p.indice);
      const link = document.createElement('a'); link.href = `opera/${o.slug}.html`;
      const t = document.createElement('strong'), s = document.createElement('span'), c = document.createElement('small');
      t.textContent = o.autoreNome; s.textContent = `${o.titolo}${k >= 0 ? ` · ${k + 1} di ${a.posti.length}` : ''} · Scheda`; c.textContent = crediti(o).slice(1).join(' · ');
      link.append(t, s, c); b.append(link);
      $('#ingrandisci').hidden = false; $('#torna').hidden = false; document.body.classList.add('davanti');
    } else {
      const t = document.createElement('strong'), s = document.createElement('span');
      t.textContent = nomeArea(area); s.textContent = sottotitoloArea(area); b.append(t, s);
      $('#ingrandisci').hidden = true; $('#torna').hidden = true; document.body.classList.remove('davanti');
    }
  }
  function cambiaArea(a, { silenzio = false } = {}) {
    if (a === area) return;
    area = a; barra();
    if (a && !silenzio) { annuncia(`${nomeArea(a)}. ${sottotitoloArea(a)}.`); history.replaceState(null, '', `#sala=${a.id}`); }
  }
  function guardaOpera(i, { annuncio = true } = {}) {
    if (i < 0 || i >= posti.length) return;
    const p = posti[i], lontano = areaDi(ed, pos)?.id !== p.area;
    const v = davanti(p, { fov: camera.fov, aspetto: W / H });
    const fermo = avvicina(ed, { x: p.x + Math.sin(p.ry) * Math.min(2.2, v.distanza), z: p.z + Math.cos(p.ry) * Math.min(2.2, v.distanza) }) || pos;
    const fai = () => {
      modo = 'opera'; scelto = i; tappe = [];
      pos.x = fermo.x; pos.z = fermo.z; yaw = p.ry; beccheggio = 0; io.position.set(pos.x, 0, pos.z); io.rotation.y = yaw + Math.PI; io.visible = false;
      cambiaArea(ed.aree.find(a => a.id === p.area), { silenzio: true });
    };
    if (lontano) { velo(() => { fai(); vistaOpera(i); }); sveglia(); } else { fai(); passa((o, m) => vistaOpera(i, o, m)); }
    stream.update(fuoco(), { selected: i, force: true });
    // davanti all'opera, la versione grande della stampa inquadrata (al telefono, solo questa)
    if (misuraDi(p) < 1536 && dati.opere[p.opera].larghezza > 768) carica(sorgente(p, 1536)).then(t => { if (scelto !== i || modo !== 'opera') { t.dispose(); return; } const m = p.foto.material, vecchia = m.map; if (!p.montata) { t.dispose(); return; } m.map = t; m.color.set(p.foto.userData.sfondo); m.needsUpdate = true; if (vecchia && vecchia !== p.montata) vecchia.dispose(); sveglia(); }).catch(() => {});
    barra();
    if (annuncio) { const o = dati.opere[p.opera]; annuncia(`Davanti all'opera: ${o.titolo}, ${o.autoreNome}.`); }
    history.replaceState(null, '', `#opera=${p.opera}`);
  }
  function tornaSala() { if (modo !== 'opera') return; modo = 'sala'; scelto = -1; passa((o, m) => vistaSala(o, m)); barra(); if (area) history.replaceState(null, '', `#sala=${area.id}`); }
  function vai(id) {
    // dalla pianta o dall'elenco: in dissolvenza, appena dentro la porta, guardando la sala
    const a = ed.aree.find(x => x.id === id); if (!a) return;
    const e = a.entrata || (a.id === 'hall' ? ed.ingresso : { x: 0, z: -1.5, yaw: 0 });
    velo(() => {
      modo = 'sala'; scelto = -1; tappe = []; pos.x = e.x; pos.z = e.z; yaw = e.yaw; beccheggio = 0;
      io.position.set(pos.x, 0, pos.z); io.rotation.y = yaw + Math.PI; area = null; cambiaArea(a); vistaSala(); barra();
      stream.update(fuoco(), { selected: tenuta(), force: true });
    });
    sveglia();
  }
  function cammina(verso) {
    const meta = avvicina(ed, verso); if (!meta) return;
    if (modo === 'opera') { modo = 'sala'; scelto = -1; barra(); }
    tappe = percorso(ed, pos, meta); incastri = 0; sveglia();
  }
  function successiva(d) {
    const lista = area?.posti?.length ? area.posti : null;
    if (modo !== 'opera') { guardaOpera(lista ? lista[0] : area?.id === 'hall' ? 0 : ed.asse); return; }
    const p = posti[scelto];
    if (p.copertina) { guardaOpera(ed.asse); return; }
    const l = ed.aree.find(a => a.id === p.area).posti, k = l.indexOf(scelto);
    guardaOpera(l[(k + d + l.length) % l.length]);
  }

  // ---------- comandi ----------
  const ray = new T.Raycaster(), v2 = new T.Vector2();
  const controls = createControls({
    canvas, joystickElement: telefono ? $('#joystick') : null, knobElement: telefono ? $('#joystick-knob') : null,
    isEnabled: () => !document.querySelector('dialog[open]'),
    onActivity: () => sveglia(),
    onKeyboardAction: a => { if (a === 'escape' && modo === 'opera') tornaSala(); },
    onTap: ({ clientX, clientY }) => {
      const r = canvas.getBoundingClientRect();
      v2.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v2, camera);
      const muri = ray.intersectObjects(scene.children.filter(o => o.isMesh && !o.userData.foro && !pavimenti.includes(o)), false)[0];
      const hit = ray.intersectObjects(cliccabili)[0];
      if (hit && (!muri || hit.distance <= muri.distance + 0.05)) {
        const i = hit.object.userData.posto;
        if (modo === 'opera' && i === scelto) { apriVisore(); return; }
        guardaOpera(i); return;
      }
      if (modo === 'opera') { tornaSala(); return; }
      const suolo = ray.intersectObjects(pavimenti)[0];
      if (suolo && (!muri || suolo.distance <= muri.distance + 0.05)) cammina({ x: suolo.point.x, z: suolo.point.z });
    },
  });
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return;
    if (e.key === 'PageDown' || e.key === '.') successiva(1); else if (e.key === 'PageUp' || e.key === ',') successiva(-1);
    else if (e.key === 'Enter' && modo === 'opera') apriVisore();
  });
  $('#succ').onclick = () => successiva(1);
  $('#prec').onclick = () => successiva(-1);
  $('#torna').onclick = () => tornaSala();

  // ---------- visore HD ----------
  const visore = creaVisore({ dialog: $('#visore'), annuncia });
  function apriVisore() {
    if (modo !== 'opera') return;
    const p = posti[scelto], o = dati.opere[p.opera], a = ed.aree.find(x => x.id === p.area);
    visore.apri({ opera: o, righe: [o.tecnica, ...crediti(o)].filter(Boolean), scheda: `opera/${o.slug}.html`, serie: a?.capitolo ? (a.capitolo.serie || a.capitolo.titolo) : a?.tipo === 'provini' ? 'Provini' : '' });
  }
  $('#ingrandisci').onclick = apriVisore;

  // ---------- pianta e sale ----------
  function elencoSale() {
    const corrente = areaDi(ed, pos)?.id;
    $('#pianta').replaceChildren(disegnaPianta(ed, { corrente, qui: { ...pos, yaw }, vai: id => { $('#sale').close(); vai(id); } }));
    const ul = $('#lista-sale'); ul.replaceChildren();
    const voci = [...ed.aree.filter(a => a.posti.length), ...ed.chiuse.map(c => ({ ...c, chiusa: true })), ...ed.aree.filter(a => a.tipo === 'hall' || a.tipo === 'incontri')];
    for (const a of voci) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.innerHTML = '<strong></strong><span></span>';
      b.querySelector('strong').textContent = a.chiusa ? a.nome : nomeArea(a);
      b.querySelector('span').textContent = a.chiusa ? 'In allestimento' : sottotitoloArea(a).replace(/^Tocca.*$/, 'Ingresso').replace(/^Le sale si.*$/, '');
      if (a.chiusa) { b.disabled = true; li.className = 'chiusa'; }
      else { if (a.id === corrente) b.setAttribute('aria-current', 'true'); b.onclick = () => { $('#sale').close(); vai(a.id); }; }
      li.append(b); ul.append(li);
    }
  }
  // Arredi: nome, designer e marchio con il link alla pagina ufficiale. Solo se acceso in data/sito.json
  // (arredi.elenco), cioè dopo l'autorizzazione scritta del gruppo Alivar a citare i marchi.
  if (dati.arredi?.elenco) {
    const ul = $('#lista-arredi');
    for (const c of elencoArredi(ed.arredi)) {
      const li = document.createElement('li'), a = document.createElement('a'), n = document.createElement('strong'), d = document.createElement('span');
      a.href = c.url; a.target = '_blank'; a.rel = 'noopener';
      n.textContent = c.nome; d.textContent = ` · ${c.designer} · ${c.marchio}`;
      a.append(n, d); li.append(a); ul.append(li);
    }
    const nota = document.createElement('li'); nota.className = 'nota'; nota.textContent = 'In sala, modelli semplificati ispirati ai pezzi originali.';
    ul.append(nota);
    $('#arredi').hidden = false;
  }
  $('#apri-sale').onclick = () => { elencoSale(); $('#sale').showModal(); };
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close(); });

  // ---------- Incontri: avatar, chat, presenza e inviti del codice esistente, con le figurine ----------
  let socialPromise;
  $('#social-open').addEventListener('click', async () => {
    const dialog = $('#social-space'); dialog.showModal();
    try {
      socialPromise ||= import('../museum/social-space.js').then(({ mountSocial }) => mountSocial({
        entry, figurine: true, autori: autoriAccount,
        getScene: () => scene,
        getPose: () => ({ x: pos.x, z: pos.z, y: 0, yaw }),
        getCatalogue: () => ({ works: [] }),
        onAvatar: avatar => rifaiFigurina(avatar),
        reachParticipant: p => {
          if (!areaDi(ed, p)) throw Error('La persona non è in una sala.');
          cammina({ x: p.x + 1, z: p.z + 1 }); annuncia(`Verso ${p.name}.`);
        },
        wake: sveglia,
      }));
      socialController = await socialPromise; socialController.open();
    } catch (e) {
      console.warn(e); socialPromise = null;
      const msg = document.createElement('p'), chiudi = document.createElement('button');
      msg.textContent = 'Gli Incontri non sono disponibili in questo momento.'; chiudi.textContent = 'Chiudi'; chiudi.onclick = () => dialog.close();
      dialog.replaceChildren(msg, chiudi);
    }
  });
  if (entry.invite || entry.auth || entry.requested) setTimeout(() => $('#social-open').click(), 0);

  // ---------- disegno: solo quando qualcosa si muove ----------
  function ridimensiona() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    if (modo === 'opera') vistaOpera(scelto); else if (!volo) vistaSala();
    sveglia();
  }
  addEventListener('resize', ridimensiona);
  function sveglia() { if (!frame && !document.hidden) frame = requestAnimationFrame(disegna); }
  function aggira(meta) {
    // un arredo sulla strada: si passa dall'angolo libero più conveniente
    const o = ed.ostacoli.find(o => contiene(o, { x: pos.x + (meta.x - pos.x) * 0.15, z: pos.z + (meta.z - pos.z) * 0.15 }) || contiene(o, meta)) || ed.ostacoli.slice().sort((a, b) => Math.hypot((a.x0 + a.x1) / 2 - pos.x, (a.z0 + a.z1) / 2 - pos.z) - Math.hypot((b.x0 + b.x1) / 2 - pos.x, (b.z0 + b.z1) / 2 - pos.z))[0];
    if (!o) return null;
    const angoli = [[o.x0 - 0.15, o.z0 - 0.15], [o.x1 + 0.15, o.z0 - 0.15], [o.x0 - 0.15, o.z1 + 0.15], [o.x1 + 0.15, o.z1 + 0.15]].map(([x, z]) => ({ x, z })).filter(c => percorribile(ed, c));
    angoli.sort((a, b) => (Math.hypot(a.x - pos.x, a.z - pos.z) + Math.hypot(a.x - meta.x, a.z - meta.z)) - (Math.hypot(b.x - pos.x, b.z - pos.z) + Math.hypot(b.x - meta.x, b.z - meta.z)));
    return angoli[0] || null;
  }
  function disegna(t) {
    frame = 0; const dt = Math.min(0.1, ultimo ? (t - ultimo) / 1000 : 1 / 60); ultimo = t;
    let ancora = false;
    const input = controls.sample(dt);
    if (input.lookX || input.lookY) {
      yaw -= input.lookX * 1.6; beccheggio = Math.max(-0.08, Math.min(0.12, beccheggio - input.lookY * 0.25));
      if (modo === 'opera') { modo = 'sala'; scelto = -1; barra(); }
    }
    if (modo === 'sala' && (input.forward || input.sideways)) {
      tappe = [];
      const v = 2.6 * dt, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const n = passo(ed, pos, { x: pos.x + (fx * input.forward + -fz * input.sideways) * v, z: pos.z + (fz * input.forward + fx * input.sideways) * v });
      pos.x = n.x; pos.z = n.z;
    }
    if (tappe.length) {
      const meta = tappe[0], dx = meta.x - pos.x, dz = meta.z - pos.z, d = Math.hypot(dx, dz);
      const resto = tappe.reduce((s, q, k) => s + (k ? Math.hypot(q.x - tappe[k - 1].x, q.z - tappe[k - 1].z) : d), 0);
      if (d < 0.08 || calma.matches && tappe.length === 1) { if (calma.matches) { pos.x = meta.x; pos.z = meta.z; } tappe.shift(); }
      else {
        const v = Math.min(d, Math.max(2.4, Math.min(7, resto / 2)) * dt);
        const prossimo = { x: pos.x + dx / d * v, z: pos.z + dz / d * v };
        if (percorribile(ed, prossimo) || !percorribile(ed, pos)) { pos.x = prossimo.x; pos.z = prossimo.z; incastri = 0; }
        else { const c = incastri++ < 3 ? aggira(meta) : null; if (c) tappe.unshift(c); else tappe.shift(); }
        // si guarda dove si va, con dolcezza
        const voluto = Math.atan2(-dx, -dz); let dy = voluto - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * Math.min(1, dt * 4);
      }
      ancora = true;
    }
    if (modo === 'sala') {
      io.position.set(pos.x, 0, pos.z); io.rotation.y = yaw + Math.PI;
      const a = areaDi(ed, pos); if (a && a !== area) cambiaArea(a);
    }
    if (volo) {
      volo.t = Math.min(1, volo.t + dt / 0.6); const k = volo.t * volo.t * (3 - 2 * volo.t);
      occhio.lerpVectors(volo.da.o, volo.a.o, k); mira.lerpVectors(volo.da.m, volo.a.m, k);
      if (volo.t >= 1) { const f = volo.fatto; volo = null; f?.(); } else ancora = true;
    } else if (modo === 'sala') vistaSala();
    camera.position.copy(occhio); camera.lookAt(mira);
    if (socialController) { ancora = socialController.update(dt, t) || ancora; ancora = true; }
    renderer.render(scene, camera);
    const f = fuoco();
    if (Math.hypot(f.x - (disegna.px ?? 1e9), f.z - (disegna.pz ?? 1e9)) > 0.5) { stream.update(f, { selected: modo === 'opera' ? scelto : tenuta() }); disegna.px = f.x; disegna.pz = f.z; }
    if (ancora || input.active) sveglia();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sveglia(); });

  // ---------- partenza: dal cartellino («Vedila in sala»), da una sala, o dalla hall ----------
  document.body.classList.add('in-sala');
  $('#comandi').hidden = false;
  if (telefono) $('#joystick').hidden = false;
  ridimensiona();
  const h = new URLSearchParams(location.hash.slice(1));
  let daOpera = posti.findIndex(p => p.opera === h.get('opera') && !p.copertina);
  if (daOpera < 0) daOpera = posti.findIndex(p => p.opera === h.get('opera'));
  const daSala = ed.aree.find(a => a.id === (h.get('sala') || h.get('capitolo')));
  area = null; cambiaArea(areaDi(ed, pos), { silenzio: true });
  if (daSala) { const e = daSala.entrata || ed.ingresso; pos.x = e.x; pos.z = e.z; yaw = e.yaw; cambiaArea(daSala, { silenzio: true }); }
  vistaSala(); barra(); stream.update(fuoco(), { selected: tenuta(), force: true });
  if (daOpera >= 0) guardaOpera(daOpera, { annuncio: false });
  if (daOpera >= 0) { vistaOpera(daOpera); volo = null; }
  annuncia(daOpera >= 0 ? `Davanti all'opera: ${dati.opere[posti[daOpera].opera].titolo}.` : `${nomeArea(area)}. Tocca il pavimento per camminare, una stampa per metterti davanti all'opera.`);
  canvas.focus({ preventScroll: true });
  // Solo per le catture di collaudo: figurine con nomi FITTIZI, mai collegate agli Incontri.
  const dimostrazione = (dove = 'qui') => {
    const gente = [['Marco Esempio', '#3e6555', 1.6, -2.4, 2.6], ['Laura Prova', '#cc754b', -1.8, -1.2, 0.5], ['Autore', null, 0.6, -4.8, 0.2, true]];
    const centroIncontri = ed.aree.find(a => a.id === 'incontri')?.rect;
    gente.forEach(([nome, colore, dx, dz, r, autore], k) => {
      const f = creaFigurina({ nome, colore, autore });
      // agli Incontri: l'autore davanti alla pedana, gli ospiti in piedi dietro le file di sedie
      const zc = centroIncontri ? (centroIncontri.z0 + centroIncontri.z1) / 2 : 0;
      const q = dove === 'incontri' && centroIncontri ? [{ x: centroIncontri.x0 + 7.4, z: zc - 1.2 }, { x: centroIncontri.x0 + 7.6, z: zc + 1.4 }, { x: centroIncontri.x0 + 3.4, z: zc + 0.2 }][k] : (avvicina(ed, { x: pos.x + dx, z: pos.z + dz }) || pos);
      f.position.set(q.x, 0, q.z); f.rotation.y = dove === 'incontri' ? (autore ? Math.PI / 2 : -Math.PI / 2 + r * 0.2) : r; scene.add(f);
    });
    sveglia();
  };
  window.__sala = { scene, renderer, ed, posti, guardaOpera, tornaSala, vai, cammina, dimostrazione, apriVisore, apriPianta: () => $('#apri-sale').click(),
    poni: (x, z, y) => { modo = 'sala'; scelto = -1; tappe = []; pos.x = x; pos.z = z; yaw = y; cambiaArea(areaDi(ed, pos), { silenzio: true }); vistaSala(); barra(); stream.update(fuoco(), { selected: tenuta(), force: true }); sveglia(); },
    pronte: () => posti.filter(p => p.foto.material.map).length };
  sveglia();
}

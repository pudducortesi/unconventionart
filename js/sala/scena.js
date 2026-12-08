// Sale «Plastico»: stanze bianche, stampe grandi, persone come figurine di gesso.
// Riusa del motore esistente: createControls (tastiera, trascinamento, tocchi), createArtStream
// (coda delle texture con limite e rilascio), gli Incontri (social-space) con le figurine.
import * as T from '../../vendor/three.module.js';
import { createControls } from '../museum/controls.js';
import { createArtStream } from '../museum/streaming.js';
import { disponiSale, dentro, salaDi, davanti, SALA } from './disposizione.js';
import { creaFigurina, coloreFigurina } from './figurine.js';

const $ = s => document.querySelector(s);

export async function apriSale({ dati, entry, annuncia }) {
  const telefono = matchMedia('(pointer:coarse)').matches || innerWidth < 900;
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  const sale = disponiSale(dati.capitoli, dati.opere);
  if (!sale.length) throw Error('Nessuna sala con opere');
  const canvas = $('#scena');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, telefono ? 2 : 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  scene.background = new T.Color('#ffffff');
  const camera = new T.PerspectiveCamera(telefono ? 70 : 52, 1, 0.1, 80);
  scene.add(new T.HemisphereLight('#ffffff', '#cfc9bf', 2.3));
  const sole = new T.DirectionalLight('#ffffff', 1.1); sole.position.set(-3, 6, 4); scene.add(sole);

  // ---------- le stanze: colori piatti, il bianco resta il bianco del fondo delle foto ----------
  const tela = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const bianco = new T.MeshBasicMaterial({ color: '#ffffff' });
  const laterale = new T.MeshBasicMaterial({ color: '#f2f1ee' });
  const soffitto = new T.MeshBasicMaterial({ color: '#fafaf9' });
  const pavimento = new T.MeshBasicMaterial({ map: tela(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e6e2db'); gr.addColorStop(1, '#dcd7ce'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) });
  const ao = new T.MeshBasicMaterial({ map: tela(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.09)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false });
  const linea = new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.06 });
  const ombraStampa = new T.MeshBasicMaterial({ map: tela(128, 128, (g, w, h) => { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetX = 1000; g.fillRect(34 - 1000, 34, w - 68, h - 68); }), transparent: true, depthWrite: false, opacity: 0.5 });
  const attesa = new T.MeshBasicMaterial({ color: '#f2f1ee' });
  const piano = (w, h, mat, pos, rot) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(...rot); scene.add(m); return m; };
  const A = SALA.altezza;
  const pavimenti = [];
  for (const s of sale) {
    const { larghezza: W, profondita: D, cz } = s;
    pavimenti.push(piano(W, D, pavimento, [0, 0, cz], [-Math.PI / 2, 0, 0]));
    piano(W, A, bianco, [0, A / 2, cz - D / 2], [0, 0, 0]);
    piano(D, A, laterale, [-W / 2, A / 2, cz], [0, Math.PI / 2, 0]);
    piano(D, A, laterale, [W / 2, A / 2, cz], [0, -Math.PI / 2, 0]);
    piano(W, A, laterale, [0, A / 2, cz + D / 2], [0, Math.PI, 0]);
    piano(W, D, soffitto, [0, A, cz], [Math.PI / 2, 0, 0]);
    piano(W - 2, 0.5, bianco, [0, A - 0.01, cz - 1], [Math.PI / 2, 0, 0]);
    piano(W, 0.35, ao, [0, 0.175, cz - D / 2 + 0.005], [0, 0, 0]);
    piano(D, 0.35, ao, [-W / 2 + 0.005, 0.175, cz], [0, Math.PI / 2, 0]);
    piano(D, 0.35, ao, [W / 2 - 0.005, 0.175, cz], [0, -Math.PI / 2, 0]);
    // linea di posa a 1,2 m dalle pareti
    piano(W - 2 * SALA.posa, 0.03, linea, [0, 0.003, cz - D / 2 + SALA.posa], [-Math.PI / 2, 0, 0]);
    piano(D - SALA.posa - 0.6, 0.03, linea, [-W / 2 + SALA.posa, 0.003, cz - SALA.posa / 2 + 0.3], [-Math.PI / 2, 0, Math.PI / 2]);
    piano(D - SALA.posa - 0.6, 0.03, linea, [W / 2 - SALA.posa, 0.003, cz - SALA.posa / 2 + 0.3], [-Math.PI / 2, 0, Math.PI / 2]);
  }

  // ---------- le stampe, a misura; le texture arrivano solo vicino al visitatore ----------
  const posti = sale.flatMap(s => s.posti.map(p => ({ ...p, sala: s })));
  const cliccabili = [];
  for (const [i, p] of posti.entries()) {
    const g = new T.Group();
    g.position.set(p.x + (p.ry ? Math.sign(-p.x) * 0.03 : 0), p.y, p.z + (p.ry ? 0 : 0.03)); g.rotation.y = p.ry;
    const ombra = new T.Mesh(new T.PlaneGeometry(p.w * 1.3, p.h * 1.3), ombraStampa); ombra.position.set(0.04, -0.05, -0.02); g.add(ombra);
    const foto = new T.Mesh(new T.PlaneGeometry(p.w, p.h), new T.MeshBasicMaterial({ color: '#ffffff', map: null, toneMapped: false }));
    foto.material.color.set('#f2f1ee'); foto.userData.posto = i; g.add(foto); cliccabili.push(foto);
    scene.add(g); p.foto = foto; p.gruppo = g;
  }
  const loader = new T.TextureLoader();
  const sorgente = (p, grande) => `opere/img/${dati.opere[p.opera].slug}-${grande ? 1536 : 768}.webp`;
  const carica = url => new Promise((ok, ko) => loader.load(url, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); ok(t); }, undefined, ko));
  const stream = createArtStream({
    slots: posti, limit: telefono ? 8 : 12, concurrency: 2, radius: 30,
    load: p => carica(sorgente(p, !telefono)),
    mount: (t, i) => { const m = posti[i].foto.material; m.map = t; m.color.set('#ffffff'); m.needsUpdate = true; sveglia(); },
    unmount: (t, i) => { const m = posti[i].foto.material; if (m.map === t) { m.map = null; m.color.set('#f2f1ee'); m.needsUpdate = true; } t?.dispose?.(); sveglia(); },
    onError: () => annuncia('Una fotografia non è disponibile. La visita continua.'),
  });

  // ---------- la propria figurina ----------
  const autoriAccount = dati.account || [];
  let mioAvatar = null; try { mioAvatar = JSON.parse(localStorage.getItem('ua-avatar-draft') || 'null'); } catch {}
  let io = creaFigurina({ colore: coloreFigurina(mioAvatar), trasparente: true }); scene.add(io);
  const rifaiFigurina = (avatar, autore = false) => { const p = io.position.clone(), r = io.rotation.y; scene.remove(io); io.userData.dispose(); io = creaFigurina({ colore: coloreFigurina(avatar, autore), autore, trasparente: true }); io.position.copy(p); io.rotation.y = r; scene.add(io); sveglia(); };

  // ---------- stato della visita ----------
  let sala = sale[0], yaw = 0, modo = 'sala', scelto = -1;
  const pos = { x: sala.ingresso.x, z: sala.ingresso.z };
  // le texture si caricano attorno a ciò che si guarda, non attorno ai piedi
  const fuoco = () => modo === 'opera' && scelto >= 0 ? { x: posti[scelto].x, z: posti[scelto].z } : { x: pos.x - Math.sin(yaw) * 5, z: pos.z - Math.cos(yaw) * 5 };
  let meta = null;                         // camminata verso un punto toccato
  let volo = null;                         // passaggio della camera
  const occhio = new T.Vector3(), mira = new T.Vector3();
  let W = 1, H = 1, frame = 0, ultimo = 0, socialController = null;

  function vistaSala(o = occhio, m = mira) {
    // alle spalle della propria figurina, un po' in alto: si vede chi c'è, ma l'occhio va alle stampe
    const d = telefono ? 2.8 : 4.2, alto = telefono ? 2.25 : 2.6;
    o.set(pos.x + Math.sin(yaw) * d, alto, pos.z + Math.cos(yaw) * d);
    m.set(pos.x - Math.sin(yaw) * 8, 1.9, pos.z - Math.cos(yaw) * 8);
  }
  function vistaOpera(i, o = occhio, m = mira) {
    const p = posti[i], v = davanti(p, { fov: camera.fov, aspetto: W / H });
    o.set(v.x, v.y, v.z); m.set(v.guarda.x, v.guarda.y, v.guarda.z);
  }
  function passa(verso, fatto) {
    const da = { o: occhio.clone(), m: mira.clone() };
    const a = { o: new T.Vector3(), m: new T.Vector3() }; verso(a.o, a.m);
    if (calma.matches) { occhio.copy(a.o); mira.copy(a.m); fatto?.(); sveglia(); return; }
    volo = { da, a, t: 0, fatto }; sveglia();
  }
  function cartellino() {
    const barra = $('#didascalia');
    if (modo === 'opera') {
      const p = posti[scelto], o = dati.opere[p.opera], nella = p.sala.posti.findIndex(x => x.opera === p.opera);
      barra.innerHTML = '';
      const a = document.createElement('a'); a.href = `opera/${o.slug}.html`;
      a.innerHTML = `<strong></strong><span></span>`; a.querySelector('strong').textContent = o.autoreNome; a.querySelector('span').textContent = `${o.titolo} · ${nella + 1} di ${p.sala.posti.length}`;
      barra.append(a);
      $('#scheda').href = `opera/${o.slug}.html`; $('#scheda').hidden = false; $('#torna').hidden = false;
      document.body.classList.add('davanti');
    } else {
      barra.textContent = ''; const s = document.createElement('span'), t = document.createElement('strong');
      t.textContent = sala.autoreNome; s.textContent = ` · ${sala.titolo} · ${sala.posti.length} opere`; barra.append(t, s);
      $('#scheda').hidden = true; $('#torna').hidden = true; document.body.classList.remove('davanti');
    }
  }
  function figureVisibili(si) { io.visible = si; scene.traverse(o => { if (o.userData.figurina && o !== io) o.visible = si; }); }
  function guardaOpera(i, { annuncio = true } = {}) {
    if (i < 0 || i >= posti.length) return;
    const p = posti[i];
    if (p.sala !== sala) cambiaSala(p.sala, { silenzio: true });
    modo = 'opera'; scelto = i; meta = null; figureVisibili(false);
    const fermo = dentro(sala, { x: p.x + Math.sin(p.ry) * 2.2, z: p.z + Math.cos(p.ry) * 2.2 }); pos.x = fermo.x; pos.z = fermo.z; yaw = p.ry; io.position.set(pos.x, 0, pos.z); io.rotation.y = yaw + Math.PI;
    passa((o, m) => vistaOpera(i, o, m));
    stream.update(fuoco(), { selected: i, force: true });
    // davanti all'opera, al telefono, la versione grande della stampa inquadrata
    if (telefono && dati.opere[p.opera].larghezza > 768) carica(sorgente(p, true)).then(t => { if (scelto !== i || modo !== 'opera') { t.dispose(); return; } const m = p.foto.material, vecchia = m.map; m.map = t; m.needsUpdate = true; if (vecchia && vecchia !== t) vecchia.dispose(); sveglia(); }).catch(() => {});
    cartellino();
    if (annuncio) { const o = dati.opere[p.opera]; annuncia(`Davanti all'opera: ${o.titolo}, ${o.autoreNome}.`); }
    history.replaceState(null, '', `#opera=${p.opera}`);
  }
  function tornaSala() { modo = 'sala'; scelto = -1; figureVisibili(true); passa((o, m) => vistaSala(o, m)); cartellino(); history.replaceState(null, '', `#capitolo=${sala.id}`); }
  function cambiaSala(s, { silenzio = false } = {}) {
    // passaggio in dissolvenza, non una camminata: niente chinetosi, niente attese
    const velo = $('#velo'); velo.classList.add('su');
    sala = s; pos.x = s.ingresso.x; pos.z = s.ingresso.z; yaw = 0; meta = null;
    io.position.set(pos.x, 0, pos.z); io.rotation.y = Math.PI;
    if (modo === 'sala') { vistaSala(); }
    stream.update(fuoco(), { force: true });
    setTimeout(() => velo.classList.remove('su'), calma.matches ? 0 : 260);
    cartellino(); elencoSale();
    if (!silenzio) { annuncia(`${s.autoreNome}, ${s.titolo}.`); history.replaceState(null, '', `#capitolo=${s.id}`); }
    sveglia();
  }
  function successiva(d) {
    if (modo !== 'opera') { guardaOpera(posti.indexOf(posti.find(p => p.sala === sala))); return; }
    guardaOpera((scelto + d + posti.length) % posti.length);
  }

  // ---------- comandi ----------
  const ray = new T.Raycaster(), v2 = new T.Vector2();
  const controls = createControls({
    canvas, joystickElement: null, knobElement: null,
    isEnabled: () => !document.querySelector('dialog[open]'),
    onActivity: () => sveglia(),
    onKeyboardAction: a => { if (a === 'escape' && modo === 'opera') tornaSala(); },
    onTap: ({ clientX, clientY }) => {
      const r = canvas.getBoundingClientRect();
      v2.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v2, camera);
      const hit = ray.intersectObjects(cliccabili)[0];
      if (hit) { guardaOpera(hit.object.userData.posto); return; }
      if (modo === 'opera') { tornaSala(); return; }
      const suolo = ray.intersectObjects(pavimenti)[0];
      if (suolo) { const s = salaDi(sale, suolo.point); if (s === sala) { meta = dentro(sala, suolo.point); sveglia(); } }
    },
  });
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return;
    if (e.key === 'PageDown' || e.key === '.') successiva(1); else if (e.key === 'PageUp' || e.key === ',') successiva(-1);
  });
  $('#succ').onclick = () => successiva(1);
  $('#prec').onclick = () => successiva(-1);
  $('#torna').onclick = () => tornaSala();
  function elencoSale() {
    const ul = $('#lista-sale'); ul.replaceChildren();
    for (const s of sale) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.innerHTML = '<strong></strong><span></span>'; b.querySelector('strong').textContent = s.autoreNome; b.querySelector('span').textContent = `${s.titolo} · ${s.posti.length} opere`;
      if (s === sala) b.setAttribute('aria-current', 'true');
      b.onclick = () => { $('#sale').close(); if (modo === 'opera') { modo = 'sala'; figureVisibili(true); } cambiaSala(s); passa((o, m) => vistaSala(o, m)); };
      li.append(b); ul.append(li);
    }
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
          const s = salaDi(sale, p); if (!s) throw Error('La persona non è in una sala.');
          if (modo === 'opera') { modo = 'sala'; figureVisibili(true); }
          if (s !== sala) cambiaSala(s);
          meta = dentro(s, { x: p.x + 1, z: p.z + 1 }); passa((o, m) => vistaSala(o, m)); annuncia(`Verso ${p.name}.`);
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
  function disegna(t) {
    frame = 0; const dt = Math.min(0.1, ultimo ? (t - ultimo) / 1000 : 1 / 60); ultimo = t;
    let ancora = false;
    const input = controls.sample(dt);
    if (input.lookX) { yaw -= input.lookX * 1.6; if (modo === 'opera') { tornaSala(); } }
    if (modo === 'sala' && (input.forward || input.sideways)) {
      meta = null;
      const v = 2.2 * dt, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const n = dentro(sala, { x: pos.x + (fx * input.forward + -fz * input.sideways) * v, z: pos.z + (fz * input.forward + fx * input.sideways) * v });
      pos.x = n.x; pos.z = n.z;
    }
    if (meta) {
      const dx = meta.x - pos.x, dz = meta.z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.05 || calma.matches) { pos.x = meta.x; pos.z = meta.z; meta = null; }
      else { const passo = Math.min(d, 2.4 * dt); pos.x += dx / d * passo; pos.z += dz / d * passo; ancora = true; }
    }
    if (modo === 'sala') { io.position.set(pos.x, 0, pos.z); io.rotation.y = yaw + Math.PI; }
    if (volo) {
      volo.t = Math.min(1, volo.t + dt / 0.6); const k = volo.t * volo.t * (3 - 2 * volo.t);
      occhio.lerpVectors(volo.da.o, volo.a.o, k); mira.lerpVectors(volo.da.m, volo.a.m, k);
      if (volo.t >= 1) { const f = volo.fatto; volo = null; f?.(); } else ancora = true;
    } else if (modo === 'sala') vistaSala();
    camera.position.copy(occhio); camera.lookAt(mira);
    if (socialController) { ancora = socialController.update(dt, t) || ancora; ancora = true; }
    renderer.render(scene, camera);
    const f = fuoco();
    if (Math.hypot(f.x - (disegna.px ?? 1e9), f.z - (disegna.pz ?? 1e9)) > 0.5) { stream.update(f, { selected: scelto }); disegna.px = f.x; disegna.pz = f.z; }
    if (ancora || input.active) sveglia();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sveglia(); });

  // ---------- partenza: dal cartellino («Vedila in sala»), da un capitolo, o dalla prima sala ----------
  document.body.classList.add('in-sala');
  $('#comandi').hidden = false;
  ridimensiona();
  const h = new URLSearchParams(location.hash.slice(1));
  const daOpera = posti.findIndex(p => p.opera === h.get('opera'));
  const daCapitolo = sale.find(s => s.id === h.get('capitolo'));
  if (daCapitolo) cambiaSala(daCapitolo, { silenzio: true });
  vistaSala(); cartellino(); stream.update(fuoco(), { force: true });
  if (daOpera >= 0) guardaOpera(daOpera, { annuncio: false });
  annuncia(`${sala.autoreNome}, ${sala.titolo}. Tocca una stampa per metterti davanti all'opera.`);
  canvas.focus({ preventScroll: true });
  // Solo per le catture di collaudo: figurine con nomi FITTIZI, mai collegate agli Incontri.
  const dimostrazione = () => [['Marco Esempio', '#3e6555', 1.6, -2.2, 2.6], ['Laura Prova', '#cc754b', -2.1, -0.6, 0.5], ['Autore', null, 0.3, -4.6, 0.2, true]].forEach(([nome, colore, dx, dz, r, autore]) => {
    const f = creaFigurina({ nome, colore, autore }); const q = dentro(sala, { x: pos.x + dx, z: pos.z + dz }); f.position.set(q.x, 0, q.z); f.rotation.y = r; scene.add(f); sveglia();
  });
  window.__sala = { scene, renderer, sale, posti, guardaOpera, tornaSala, cambiaSala, dimostrazione };
  sveglia();
}

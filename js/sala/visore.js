// Visore HD: la stampa a tutto schermo, su fondo bianco, con il cartellino e i crediti.
// Ingrandimento con due dita, rotella o doppio tocco; trascinamento quando è ingrandita.
export function creaVisore({ dialog, annuncia = () => {} }) {
  const $ = s => dialog.querySelector(s);
  const tela = $('.visore-tela'), img = $('img');
  let s = 1, x = 0, y = 0;
  const tocchi = new Map();
  let pizzico = null, ultimoTocco = 0;
  const applica = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${s})`; dialog.classList.toggle('ingrandita', s > 1.01); };
  const limita = () => {
    s = Math.max(1, Math.min(5, s));
    const r = tela.getBoundingClientRect(), mx = (r.width * (s - 1)) / 2, my = (r.height * (s - 1)) / 2;
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    if (s === 1) { x = 0; y = 0; }
  };
  const zoom = (fattore, cx, cy) => {
    const r = tela.getBoundingClientRect(), px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2;
    const prima = s; s *= fattore; limita(); const k = s / prima;
    x = px - (px - x) * k; y = py - (py - y) * k; limita(); applica();
  };
  tela.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
  tela.addEventListener('pointerdown', e => {
    tela.setPointerCapture?.(e.pointerId); tocchi.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tocchi.size === 2) { const [a, b] = [...tocchi.values()]; pizzico = { d: Math.hypot(a.x - b.x, a.y - b.y), s }; }
    const ora = performance.now();
    if (tocchi.size === 1 && ora - ultimoTocco < 320) { if (s > 1.01) { s = 1; limita(); applica(); } else zoom(2.5, e.clientX, e.clientY); }
    ultimoTocco = ora;
  });
  tela.addEventListener('pointermove', e => {
    const prima = tocchi.get(e.pointerId); if (!prima) return;
    tocchi.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tocchi.size === 2 && pizzico) {
      const [a, b] = [...tocchi.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      zoom((pizzico.s * d / pizzico.d) / s, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (s > 1.01) { x += e.clientX - prima.x; y += e.clientY - prima.y; limita(); applica(); }
  });
  for (const n of ['pointerup', 'pointercancel']) tela.addEventListener(n, e => { tocchi.delete(e.pointerId); if (tocchi.size < 2) pizzico = null; });
  dialog.addEventListener('close', () => { img.removeAttribute('src'); img.removeAttribute('srcset'); });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  return {
    apri({ opera, righe, scheda, serie }) {
      s = 1; x = 0; y = 0; applica();
      img.alt = opera.alt || 'Fotografia';
      img.srcset = `opere/img/${opera.slug}-768.webp 768w, opere/img/${opera.slug}-1536.webp 1536w`;
      img.sizes = '100vw';
      img.src = `opere/img/${opera.slug}-1536.webp`;
      $('#visore-autore').textContent = opera.autoreNome || '';
      $('#visore-titolo').textContent = [opera.titolo, serie].filter(Boolean).join(' · ');
      $('#visore-crediti').replaceChildren(...righe.map(r => { const li = document.createElement('li'); li.textContent = r; return li; }));
      $('#visore-scheda').href = scheda;
      dialog.showModal();
      annuncia(`Opera a tutto schermo: ${opera.titolo}. Due dita o doppio tocco per ingrandire.`);
    },
  };
}

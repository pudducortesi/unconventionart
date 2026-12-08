// Pianta dell'edificio in SVG, disegnata dallo stesso progetto della scena (edificio.js).
// L'ingresso è in basso, la sala del Capitolo I in alto, in asse. Le sale si toccano per andarci.
const NS = 'http://www.w3.org/2000/svg';
const el = (nome, attr = {}, figli = []) => {
  const e = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
  for (const f of figli) e.append(f);
  return e;
};
const testo = (t, x, y, cls) => { const e = el('text', { x, y, class: cls, 'text-anchor': 'middle' }); e.textContent = t; return e; };

export function disegnaPianta(ed, { corrente, qui, vai }) {
  const m = 2, L = ed.limiti;
  const svg = el('svg', { viewBox: `${L.x0 - m} ${L.z0 - m} ${L.x1 - L.x0 + 2 * m} ${L.z1 - L.z0 + 2 * m + 3}`, class: 'pianta', role: 'group', 'aria-label': 'Pianta delle sale. Tocca una sala per andarci.' });
  const etichetta = a => {
    if (a.tipo === 'sala' && a.capitolo) return [a.capitolo.autoreNome, a.capitolo.serie ? `${a.capitolo.numero} · ${a.capitolo.serie}` : `Capitolo ${a.capitolo.numero}`];
    if (a.tipo === 'provini') return ['Provini', `${a.posti.length} fotografie`];
    if (a.tipo === 'incontri') return ['Incontri', 'su invito'];
    return [a.nome, ''];
  };
  const scritte = [];
  for (const c of ed.chiuse) {
    const r = c.rect, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    svg.append(el('g', { class: 'chiusa', 'aria-label': `${c.nome}, in allestimento` }, [
      el('rect', { x: r.x0, y: r.z0, width: r.x1 - r.x0, height: r.z1 - r.z0 }),
    ]));
    scritte.push(el('g', { class: 'chiusa' }, [testo(c.nome, cx, cz - 0.3, 'nome'), testo('in allestimento', cx, cz + 1.7, 'nota')]));
  }
  for (const a of ed.aree) {
    const r = a.rect, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const [uno, due] = etichetta(a);
    const g = el('g', { class: `vano ${a.tipo}${a.id === corrente ? ' qui' : ''}`, role: 'button', tabindex: '0', 'data-id': a.id, 'aria-label': `${uno}${due ? `, ${due}` : ''}${a.id === corrente ? ', sei qui' : ''}` }, [
      el('rect', { x: r.x0, y: r.z0, width: r.x1 - r.x0, height: r.z1 - r.z0 }),
    ]);
    // la promenade ha l'etichetta in verticale, lungo il percorso
    if (a.tipo === 'promenade') { const t = testo(uno, 0, 0, 'nota'); t.setAttribute('transform', `translate(${cx + 0.45} ${cz}) rotate(-90)`); scritte.push(t); }
    else { scritte.push(testo(uno, cx, cz - (due ? 0.3 : -0.6), 'nome')); if (due) scritte.push(testo(due, cx, cz + 1.7, 'nota')); }
    const scegli = e => { e.preventDefault(); vai(a.id); };
    g.addEventListener('click', scegli);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') scegli(e); });
    svg.append(g);
  }
  for (const p of ed.posti) {
    const t = p.piccola ? 0.5 : Math.max(p.w, 1), nx = Math.sin(p.ry), nz = Math.cos(p.ry);
    svg.append(el('line', { x1: p.x - nz * t / 2, y1: p.z + nx * t / 2, x2: p.x + nz * t / 2, y2: p.z - nx * t / 2, class: 'opera' }));
  }
  for (const s of ed.soglie) {
    const tx = Math.cos(s.ry), tz = -Math.sin(s.ry), w = s.chiusa ? s.porta.w + 0.6 : s.porta.w + 1.2;
    svg.append(el('line', { x1: s.x - tx * w / 2, y1: s.z - tz * w / 2, x2: s.x + tx * w / 2, y2: s.z + tz * w / 2, class: s.chiusa ? 'soglia chiusa' : 'soglia' }));
  }
  for (const a of ed.arredi) svg.append(el('rect', { x: a.x - a.w / 2, y: a.z - a.d / 2, width: a.w, height: a.d, class: 'arredo' }));
  // le scritte sopra tutto, su un fondo bianco che le rende leggibili sopra panche e opere
  for (const t of scritte) svg.append(t);
  svg.append(testo('Ingresso', 0, L.z1 + 2.6, 'nota'));
  if (qui) {
    const f = el('g', { class: 'segno', transform: `translate(${qui.x} ${qui.z}) rotate(${-qui.yaw * 180 / Math.PI})` }, [
      el('circle', { r: 1.1 }), el('path', { d: 'M0 -2.6 L0.9 -1.1 L-0.9 -1.1 Z' }),
    ]);
    svg.append(f);
  }
  return svg;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { componi, pagine, scritto, titoloGrezzo, datiSale } from '../tools/facciata.mjs';
import { CATALOGO, elencoArredi } from '../js/sala/arredi.js';
import { progettaEdificio, percorribile, percorso, areaDi, avvicina, davanti, crediti, contiene } from '../js/sala/edificio.js';

const catalogo = ['a', 'b', 'c', 'd'].map((x, i) => ({ id: `${x}0000000-0000-4000-8000-00000000000${i}`, file: `_MG_520${i}`, larghezza: 1024, altezza: 1536, credito: 'UnconventionArt', titolo_live: `_MG_520${i}` }));
const autori = { autori: [{ id: 'ua', ruolo: 'autore', nome: 'UnconventionArt', credito_catalogo: 'UnconventionArt' }, { id: 'marta', ruolo: 'autrice', nome: 'Marta' }],
  ospiti: [{ id: 'si', nome: 'Ospite Autorizzato', autorizzazione: true }, { id: 'no', nome: 'Ospite Senza Permesso', autorizzazione: false }] };
const selezione = { copertina: catalogo[1].id, capitoli: [
  { id: 'c1', numero: 'I', autore: 'ua', serie: { titolo: '[da scrivere]', da_scrivere: true }, opere: [catalogo[1].id, catalogo[0].id] },
  { id: 'c2', numero: 'II', autore: 'no', opere: [catalogo[2].id] }],
  opere: { _comune: { titolo: 'Senza titolo', tecnica: 'Fotografia digitale', alt: 'Ritratto' } } };
const sito = { url: 'https://esempio.invalid', nome: 'UnconventionArt', richieste: { email: 'x@esempio.invalid' } };
const m = componi({ catalogo, selezione, autori, sito });

test('capitoli dalla selezione, il resto nei Provini', () => {
  assert.deepEqual(m.capitoli.map(c => c.id), ['c1']);
  assert.deepEqual(m.capitoli[0].opere, [catalogo[1].id, catalogo[0].id]);
  assert.deepEqual(m.provini, [catalogo[2].id, catalogo[3].id]);
});
test('ospiti solo con autorizzazione: true', () => {
  assert.deepEqual(m.autori.map(a => a.id), ['ua', 'marta', 'si']);
});
test('nomi di file mai come titolo: «Senza titolo» e da_rinominare', () => {
  for (const o of m.opere.values()) { assert.equal(o.titolo, 'Senza titolo'); assert.equal(o.da_rinominare, true); assert.equal(o.autoreNome, 'UnconventionArt'); }
  assert(titoloGrezzo('_MG_5253') && titoloGrezzo('IMG_0001.jpg') && !titoloGrezzo('Notturno'));
  assert.equal(scritto('[da scrivere]'), ''); assert.equal(scritto({ valore: 'x', da_scrivere: true }), '');
});
test('pagine: niente Edizioni senza dati, cartellino con autore e richiesta', () => {
  const p = pagine({ ...m, base: '', css: 'c.css', fonts: { titolo: 'f.woff2' }, logo: 'l.webp', logo2x: 'l2.webp', ingressoJs: 'i.js', richiesta: s => `mailto:x@esempio.invalid?subject=${encodeURIComponent(s)}` });
  assert(!p.has('edizioni.html'));
  const opera = p.get(`opera/${catalogo[1].id.slice(0, 8)}.html`);
  assert.match(opera, /Richiedi informazioni/); assert.match(opera, /<dt>Fotografia<\/dt><dd>UnconventionArt/); assert.doesNotMatch(opera, /_MG_/);
  assert.doesNotMatch(p.get('opere.html'), /da scrivere/);
  assert(p.has('autore/marta.html') && !p.has('autore/no.html'));
  const conEdizioni = componi({ catalogo, selezione, autori, sito, edizioni: { edizioni: [{ opera: catalogo[1].id, formato: '40×60' }] } });
  assert.equal(conEdizioni.mostraEdizioni, true);
});
// ---------- l'edificio ----------
const ids = n => Array.from({ length: n }, (_, i) => `o${i}`);
function datiProva({ capitolo = 12, provini = 66, allestimento = [{ id: 'marta', titolo: 'Marta' }, { id: 'ospiti', titolo: 'Ospiti' }] } = {}) {
  const tutte = ids(capitolo + provini);
  const opere = Object.fromEntries(tutte.map((id, i) => [id, { slug: id, titolo: `T${i}`, autoreNome: 'Autore Prova', larghezza: i % 3 ? 1536 : 1024, altezza: i % 3 ? 1024 : 1536, modella: 'Modella Prova', mua: 'Modella Prova' }]));
  return { capitoli: [{ id: 'capitolo-1', numero: 'I', serie: 'Pittura nera', titolo: 'Capitolo I · Pittura nera', autoreNome: 'Autore Prova', opere: tutte.slice(0, capitolo) }], provini: tutte.slice(capitolo), copertina: 'o0', allestimento, opere };
}
test('sale.json: provini, copertina, crediti e sale in allestimento senza nomi di file', () => {
  const s = datiSale(m);
  assert.deepEqual(s.provini, m.provini);
  assert.equal(s.copertina, catalogo[1].id);
  assert.deepEqual(s.allestimento.map(a => a.id), ['marta', 'ospiti']);
  assert.equal(Object.keys(s.opere).length, catalogo.length);
  assert.doesNotMatch(JSON.stringify(s), /_MG_/);
});
test('edificio: hall, promenade, sala del capitolo in asse, Provini, Incontri; sale vuote chiuse', () => {
  const ed = progettaEdificio(datiProva());
  assert.deepEqual(ed.aree.map(a => a.tipo).sort(), ['hall', 'incontri', 'promenade', 'provini', 'sala']);
  const sala = ed.aree.find(a => a.id === 'capitolo-1'), prov = ed.aree.find(a => a.tipo === 'provini');
  assert.equal(sala.posti.length, 12); assert.equal(prov.posti.length, 66);
  // ordine della serie rispettato: la prima opera è sola sul fondo, in asse con l'ingresso
  assert.deepEqual(sala.posti.map(i => ed.posti[i].opera), ids(12));
  const prima = ed.posti[ed.asse];
  assert.equal(prima.opera, 'o0'); assert(Math.abs(prima.x - ed.ingresso.x) < 1e-9 && prima.parete === 'fondo');
  // le sale in allestimento non sono percorribili: solo la soglia chiusa e la sagoma in pianta
  assert.deepEqual(ed.chiuse.map(c => c.nome), ['Marta', 'Ospiti']);
  assert(ed.soglie.filter(s => s.chiusa).length === 2);
  for (const c of ed.chiuse) assert(!percorribile(ed, { x: (c.rect.x0 + c.rect.x1) / 2, z: (c.rect.z0 + c.rect.z1) / 2 }));
  // la copertina sta nella hall
  assert(ed.posti.some(p => p.copertina && p.area === 'hall' && p.opera === 'o0'));
  // Provini più raccolta e più bassa della sala del capitolo
  assert(prov.altezza < sala.altezza && (prov.rect.x1 - prov.rect.x0) * (prov.rect.z1 - prov.rect.z0) < (sala.rect.x1 - sala.rect.x0) * (sala.rect.z1 - sala.rect.z0));
});
test('edificio: stampe distanziate e dentro le pareti della propria sala', () => {
  const ed = progettaEdificio(datiProva());
  for (const a of ed.aree) {
    const ps = a.posti.map(i => ed.posti[i]);
    for (const p of ps) assert(contiene(a.rect, p, -0.1), `${a.id}: stampa fuori dalla sala`);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const u = ps[i], v = ps[j];
      if (Math.abs(u.ry - v.ry) > 1e-6) continue;
      const lungo = Math.hypot(u.x - v.x, u.z - v.z), su = Math.abs(u.y - v.y);
      assert(lungo >= (u.w + v.w) / 2 + 0.1 || su >= (u.h + v.h) / 2 + 0.1, `${a.id}: stampe sovrapposte`);
    }
    for (const p of ps) { const v = davanti(p); assert(v.distanza >= 0.9 && v.distanza <= 5.5); assert(p.y - p.h / 2 > 0.5 && p.y + p.h / 2 < a.altezza); }
  }
});
test('edificio: porte percorribili, percorsi dalla hall a ogni sala', () => {
  const ed = progettaEdificio(datiProva());
  assert(percorribile(ed, ed.ingresso));
  for (const a of ed.aree) {
    const meta = avvicina(ed, a.entrata || a.via?.[0] || ed.ingresso);
    assert(meta && areaDi(ed, meta) === a, `${a.id}: entrata`);
    const tappe = percorso(ed, ed.ingresso, meta);
    let da = ed.ingresso;
    for (const t of tappe) {
      for (let k = 1; k <= 40; k++) {
        const q = { x: da.x + (t.x - da.x) * k / 40, z: da.z + (t.z - da.z) * k / 40 };
        assert(ed.aree.some(x => contiene(x.rect, q)) || ed.passaggi.some(g => contiene(g.rect, q)), `${a.id}: il percorso attraversa un muro`);
      }
      da = t;
    }
  }
  // nessun passaggio attraverso i muri: dalla promenade non si entra in Provini fuori dalla porta
  const prov = ed.aree.find(a => a.tipo === 'provini');
  assert(!percorribile(ed, { x: prov.rect.x0 - 0.4, z: prov.rect.z0 + 1 }));
});
test('edificio: cresce con i capitoli; senza provini né sale chiuse resta coerente', () => {
  const d = datiProva({ provini: 0, allestimento: [] });
  d.capitoli.push({ id: 'capitolo-2', numero: 'II', serie: 'Altra', autoreNome: 'Marta', opere: ['o1', 'o2', 'o3'] });
  d.capitoli[0].opere = d.capitoli[0].opere.filter(x => !['o1', 'o2', 'o3'].includes(x));
  const ed = progettaEdificio(d);
  assert(ed.aree.some(a => a.id === 'capitolo-2' && a.posti.length === 3));
  assert(!ed.aree.some(a => a.tipo === 'provini') && !ed.chiuse.length);
  assert.deepEqual(crediti({ autoreNome: 'A', modella: 'B', mua: 'B' }), ['Fotografia A', 'Modella, trucco e body painting B']);
});

// ---------- gli arredi ----------
test('arredi: pezzi dei cataloghi ufficiali, misure vere, dentro la propria sala', () => {
  const ed = progettaEdificio(datiProva());
  const pezzi = ed.arredi.filter(a => a.tipo === 'pezzo');
  assert(pezzi.length >= 20);
  for (const a of pezzi) {
    const c = CATALOGO[a.pezzo];
    assert(c, a.pezzo);
    assert.match(c.url, /^https:\/\/(www\.alivar\.com|www\.mvsevm\.it|internoitaliano\.com)\//, `${a.pezzo}: solo pagine ufficiali`);
    assert(c.nome && c.designer && ['Alivar', 'Mvsevm', 'Interno Italiano'].includes(c.marchio));
    // scala vera: sedute tra 35 e 50 cm, tavoli tra 70 e 76 cm, niente fuori misura
    assert(c.misure.h > 0.3 && c.misure.h < 1.1 && c.misure.l < 3.1 && c.misure.p < 2);
    const r = ed.aree.find(x => x.id === a.area).rect;
    assert(a.x - a.w / 2 > r.x0 + 0.2 && a.x + a.w / 2 < r.x1 - 0.2 && a.z - a.d / 2 > r.z0 + 0.2 && a.z + a.d / 2 < r.z1 - 0.2, `${a.pezzo}: fuori dalla sala`);
  }
  // tutti e tre i marchi; l'elenco non ripete i pezzi
  assert.deepEqual([...new Set(elencoArredi(ed.arredi).map(c => c.marchio))].sort(), ['Alivar', 'Interno Italiano', 'Mvsevm']);
  assert.equal(new Set(elencoArredi(ed.arredi).map(c => c.url)).size, elencoArredi(ed.arredi).length);
});
test('arredi: la vista in asse e le porte restano libere, ogni opera si raggiunge', () => {
  const ed = progettaEdificio(datiProva());
  // dall'ingresso alla prima opera, una fascia di 2 m senza ostacoli
  const prima = ed.posti[ed.asse];
  for (let z = ed.ingresso.z; z > prima.z + 1.5; z -= 0.25) for (const x of [-1, 0, 1]) assert(!ed.ostacoli.some(o => contiene(o, { x, z })), `asse occupato a z=${z}`);
  // porte, tappe dei percorsi ed entrate libere dagli arredi
  for (const a of ed.aree) for (const t of [...(a.via || []), ...(a.entrata ? [a.entrata] : [])]) assert(percorribile(ed, t), `${a.id}: tappa occupata`);
  for (const g of ed.passaggi) assert(!ed.ostacoli.some(o => o.x0 < g.rect.x1 && o.x1 > g.rect.x0 && o.z0 < g.rect.z1 && o.z1 > g.rect.z0), 'porta occupata');
  // davanti a ogni stampa ci si può fermare
  for (const p of ed.posti) {
    const v = davanti(p), fermo = avvicina(ed, { x: p.x + Math.sin(p.ry) * Math.min(2.2, v.distanza), z: p.z + Math.cos(p.ry) * Math.min(2.2, v.distanza) });
    assert(fermo && !ed.ostacoli.some(o => contiene(o, fermo)), `${p.opera}: non raggiungibile`);
  }
});
test('arredi: l\'elenco con i marchi resta spento senza autorizzazione', async () => {
  const sito = JSON.parse(await readFile('data/sito.json', 'utf8'));
  assert.equal(sito.arredi?.elenco, false);
  assert.equal(datiSale(m).arredi.elenco, false);
});

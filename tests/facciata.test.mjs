import test from 'node:test';
import assert from 'node:assert/strict';
import { componi, pagine, scritto, titoloGrezzo } from '../tools/facciata.mjs';
import { disponiSale, dentro, davanti, SALA } from '../js/sala/disposizione.js';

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
test('sale: una per capitolo, stampe sulle pareti, visitatore oltre la linea di posa', () => {
  const opere = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`o${i}`, { larghezza: i % 2 ? 1536 : 1024, altezza: i % 2 ? 1024 : 1536 }]));
  const sale = disponiSale([{ id: 's1', titolo: 'Capitolo I', opere: Object.keys(opere) }, { id: 'vuota', opere: [] }], opere);
  assert.equal(sale.length, 1);
  const [s] = sale;
  assert.equal(s.posti.length, 12);
  assert.deepEqual(new Set(s.posti.map(p => p.opera)).size, 12);
  for (const p of s.posti) {
    assert(Math.max(p.w, p.h) <= SALA.latoOrizzontale + 1e-9 && p.y - p.h / 2 > 0.8, 'stampa grande, sopra le teste');
    const v = davanti(p); assert(v.distanza >= 1.6 && v.distanza <= 5.2);
  }
  for (let i = 1; i < s.posti.length; i++) {
    const a = s.posti[i - 1], b = s.posti[i];
    if (a.ry === b.ry) assert(Math.hypot(a.x - b.x, a.z - b.z) >= Math.max(a.w, b.w) + 0.3, 'stampe distanziate');
  }
  const q = dentro(s, { x: 100, z: -100 });
  assert(q.x <= s.larghezza / 2 - SALA.posa && q.z >= s.cz - s.profondita / 2 + SALA.posa);
});

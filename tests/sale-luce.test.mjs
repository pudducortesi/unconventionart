// La luce cotta delle sale (js/sala/luce.js): atlante, faretti, cottura.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { progettaEdificio, contiene } from '../js/sala/edificio.js';
import { atlante, uvLuce, faretti, binari, cuoci, codifica, sottrai, normaleMuro, superfici } from '../js/sala/luce.js';

const ids = n => Array.from({ length: n }, (_, i) => `o${i}`);
function datiProva({ capitolo = 12, provini = 66, allestimento = [{ id: 'marta', titolo: 'Marta' }, { id: 'ospiti', titolo: 'Ospiti' }] } = {}) {
  const tutte = ids(capitolo + provini);
  const opere = Object.fromEntries(tutte.map((id, i) => [id, { slug: id, titolo: `T${i}`, autoreNome: 'Autore Prova', larghezza: i % 3 ? 1536 : 1024, altezza: i % 3 ? 1024 : 1536 }]));
  return { capitoli: [{ id: 'capitolo-1', numero: 'I', serie: 'Pittura nera', titolo: 'Capitolo I · Pittura nera', autoreNome: 'Autore Prova', opere: tutte.slice(0, capitolo) }], provini: tutte.slice(capitolo), copertina: 'o0', allestimento, opere };
}
const ed = progettaEdificio(datiProva());
const at = atlante(ed);

test('luce: ogni pavimento, muro pieno e soffitto ha il suo riquadro, senza sovrapposizioni', () => {
  const s = at.superfici;
  assert.equal(s.filter(c => c.tipo === 'pavimento' && c.id.startsWith('pav:')).length, ed.aree.length);
  assert.equal(s.filter(c => c.tipo === 'soffitto').length, ed.aree.length);
  assert.equal(s.filter(c => c.tipo === 'muro').length, ed.muri.filter(m => !m.vetrata).length);
  for (const c of s) assert(c.px >= 0 && c.py >= 0 && c.px + c.tw <= at.W && c.py + c.th <= at.H, `${c.id}: fuori dall'atlante`);
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
    const a = s[i], b = s[j];
    assert(!(a.px < b.px + b.tw && b.px < a.px + a.tw && a.py < b.py + b.th && b.py < a.py + a.th), `${a.id} e ${b.id} si sovrappongono`);
  }
  assert(at.W * at.H <= 1024 * 1024, 'lightmap al massimo 1024 × 1024');
});

test('luce: la chiave dipende dall\'edificio, ed è stabile', () => {
  assert.equal(atlante(progettaEdificio(datiProva())).chiave, at.chiave);
  assert.notEqual(atlante(progettaEdificio(datiProva({ capitolo: 14 }))).chiave, at.chiave);
});

test('luce: i muri guardano dentro una sala; le coordinate stanno nel riquadro giusto', () => {
  for (const c of superfici(ed).filter(c => c.tipo === 'muro')) {
    const m = ed.muri[c.muro], n = normaleMuro(ed, m);
    const dentro = [0.25, 0.5, 0.75].some(t => ed.aree.some(a => contiene(a.rect, { x: m.a.x + (m.b.x - m.a.x) * t + n.x * 0.3, z: m.a.z + (m.b.z - m.a.z) * t + n.z * 0.3 })));
    assert(dentro, `muro ${c.muro}: la normale non entra in nessuna sala`);
  }
  for (const c of at.superfici) {
    const [u, v] = uvLuce(at, c, { x: c.o.x + c.u.x * c.lu / 2 + c.v.x * c.lv / 2, y: c.o.y + c.u.y * c.lu / 2 + c.v.y * c.lv / 2, z: c.o.z + c.u.z * c.lu / 2 + c.v.z * c.lv / 2 });
    assert(u * at.W > c.px && u * at.W < c.px + c.tw && (1 - v) * at.H > c.py && (1 - v) * at.H < c.py + c.th, `${c.id}: uv fuori dal riquadro`);
  }
});

test('luce: un faretto per stampa grande, mai dentro un lucernario; binari sotto il soffitto della sala', () => {
  const f = faretti(ed);
  const grandi = ed.posti.filter(p => !p.piccola).length;
  assert.equal(f.filter(x => !ed.posti[x.posti[0]].piccola).length, grandi);
  assert(f.filter(x => ed.posti[x.posti[0]].piccola).length <= Math.ceil(ed.posti.filter(p => p.piccola).length / 2));
  for (const x of f) {
    const a = ed.aree.find(a => a.id === x.area);
    assert(contiene(a.rect, x), 'faretto fuori dalla sala');
    assert(x.y < a.altezza && x.y > x.mira.y, 'faretto sotto il soffitto e sopra la stampa');
    for (const l of ed.lucernari) assert(!contiene(l.rect, x, -0.2), 'faretto dentro un lucernario');
  }
  for (const b of binari(ed)) { const a = ed.aree.find(a => a.id === b.area); assert(contiene(a.rect, b.a, -0.05) && contiene(a.rect, b.b, -0.05), 'binario fuori dalla sala'); }
});

test('luce: sottrazione di rettangoli', () => {
  const r = { x0: 0, x1: 10, z0: 0, z1: 10 };
  const pezzi = sottrai(r, { x0: 4, x1: 6, z0: 4, z1: 6 });
  assert.equal(pezzi.reduce((s, p) => s + (p.x1 - p.x0) * (p.z1 - p.z0), 0), 96);
  assert.deepEqual(sottrai(r, { x0: 20, x1: 30, z0: 0, z1: 1 }), [r]);
});

test('luce cotta: valori finiti, ombra sotto il tavolo dei Provini, lame di luce sopra le stampe', () => {
  const luce = cuoci(ed, at);
  for (let i = 0; i < luce.dati.length; i += 997) assert(Number.isFinite(luce.dati[i]) && luce.dati[i] >= 0);
  const val = (id, p) => { const c = at.mappa.get(id), [u, v] = uvLuce(at, c, p), k = (Math.floor((1 - v) * at.H) * at.W + Math.floor(u * at.W)) * 3; return luce.dati[k + 1]; };
  const t = ed.arredi.find(a => a.pezzo === 'vernissage');
  assert(val('pav:provini', { x: t.x, y: 0, z: t.z }) < 0.8 * val('pav:provini', { x: t.x + (t.x > 10 ? -3.5 : 3.5), y: 0, z: t.z }), 'ombra sotto il tavolo');
  // sulla parete di fondo del Capitolo I: sopra la stampa in asse c'è più luce che a 3 m di lato
  const sala = ed.aree.find(a => a.id === 'capitolo-1'), asse = ed.posti[ed.asse];
  const muro = at.superfici.find(c => c.tipo === 'muro' && c.area === 'capitolo-1' && Math.abs(c.o.z - sala.rect.z0) < 0.01 && Math.abs(c.u.z) < 0.01);
  const sopra = val(muro.id, { x: asse.x, y: asse.y + asse.h / 2 + 0.5, z: sala.rect.z0 }), lato = val(muro.id, { x: asse.x + 3.5, y: asse.y + asse.h / 2 + 0.5, z: sala.rect.z0 });
  assert(sopra > 1.15 * lato, `lama di luce sopra la stampa (${sopra.toFixed(2)} contro ${lato.toFixed(2)})`);
  const byte = codifica(luce);
  assert.equal(byte.length, at.W * at.H * 4);
});

test('build: la lightmap pubblicata corrisponde all\'edificio di sale.json; texture leggere e con i crediti', async () => {
  const exists = p => access(p).then(() => true, () => false);
  if (!(await exists('dist/data/sale.json'))) return;
  const dati = JSON.parse(await readFile('dist/data/sale.json', 'utf8'));
  const chiave = atlante(progettaEdificio(dati)).chiave;
  assert(await exists(`dist/sale/luce-${chiave}.webp`), 'lightmap per questo edificio');
  const crediti = await readFile('CREDITI-TEXTURE.md', 'utf8');
  for (const nome of ['intonaco-colore', 'intonaco-normale', 'resina-colore', 'resina-ruvidezza', 'resina-normale', 'legno-colore', 'legno-normale', 'marmo-colore', 'pelle-normale', 'tessuto-normale'])
    assert(crediti.includes(nome), `${nome} nei crediti`);
});

// Cottura della luce delle sale: da dist/data/sale.json alla lightmap dist/sale/luce-<chiave>.webp.
// La scena calcola la stessa chiave dallo stesso edificio: se il file manca, le sale restano illuminate senza lightmap.
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import sharp from 'sharp';
import { progettaEdificio } from '../js/sala/edificio.js';
import { atlante, cuoci, codifica } from '../js/sala/luce.js';

export async function cuociLuce({ dist = 'dist' } = {}) {
  const t0 = Date.now();
  const dati = JSON.parse(await readFile(`${dist}/data/sale.json`, 'utf8'));
  const ed = progettaEdificio(dati);
  const at = atlante(ed);
  const luce = cuoci(ed, at);
  await mkdir(`${dist}/sale`, { recursive: true });
  for (const f of await readdir(`${dist}/sale`)) if (f.startsWith('luce-')) await rm(`${dist}/sale/${f}`);
  const file = `${dist}/sale/luce-${at.chiave}.webp`;
  const info = await sharp(Buffer.from(codifica(luce)), { raw: { width: at.W, height: at.H, channels: 4 } }).webp({ quality: 92, alphaQuality: 80, smartSubsample: true, effort: 6 }).toFile(file);
  return { file, W: at.W, H: at.H, byte: info.size, ms: Date.now() - t0 };
}
if (process.argv[1]?.endsWith('cuoci-luce.mjs')) console.log(await cuociLuce({ dist: process.argv[2] || 'dist' }));

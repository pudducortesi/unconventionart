import assert from "node:assert/strict";
import { readFile, access, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
const exists = path => access(path).then(() => true, () => false);
// Pagine sorgente nella radice: lingua, un solo h1, id unici, collegamenti locali (sorgente o build).
const pages = (await readdir(".")).filter((path) => path.endsWith(".html"));
for (const file of pages) {
  const html = await readFile(file, "utf8");
  assert.match(html, /<html lang="it"/, file);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${file}: one h1`);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `${file}: unique IDs`);
  // museo-precedente.html non si pubblica: la sua foto di riserva (images/kavyar/01.jpg) manca da prima.
  if (file !== 'museo-precedente.html') for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|#|data:)/.test(url)) continue;
    const path = url.split(/[?#]/)[0];
    assert((await exists(path)) || (await exists(join("dist", path))), `${file}: missing ${path}`);
  }
}
const publishing = JSON.parse(await readFile('data/publishing.json','utf8'));
const liveCatalogue = publishing.enabled && publishing.liveCatalogue !== false;
const data = JSON.parse(await readFile("data/catalogue.json", "utf8"));
assert.equal(new Set(data.works.map((w) => w.id)).size, data.works.length, "Unique work identifiers");
for (const work of data.works) {
  assert(data.collections.some((c) => c.id === work.collection), "Known collection");
  // Con il catalogo live attivo il catalogo statico non si pubblica: i suoi file possono mancare.
  if (!liveCatalogue) { await access(work.image); for (const image of work.variants || []) await access(image); }
}
for (const path of ["dist/data/local-catalogue.json", "dist/images/private"])
  assert.equal(await exists(path), false, `Private material leaked into production build: ${path}`);
console.log(`${pages.length} pages checked: local links, headings, IDs, catalogue references, production asset isolation.`);

// Il vecchio museo resta nel repository (museo-precedente.html) ma non nella build.
const museum = await readFile("museo-precedente.html", "utf8");
const controller = await readFile("js/museum/main.js", "utf8");
const museumIds = new Set([...museum.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
for (const [, id] of controller.matchAll(/\$\("#([\w-]+)"\)/g)) assert(museumIds.has(id), `Controller references missing element: ${id}`);
const studioSource = await readFile("js/museum/collector-studio.js", "utf8");
for (const [,id] of studioSource.matchAll(/\$\('#([\w-]+)'\)/g)) assert(museumIds.has(id), `Missing Studio element: ${id}`);
assert(!/retainAll:\s*true/.test(controller), "Do not download every photograph at once (UX-TECNICO B1)");

// ---------- Build pubblicata ----------
async function htmlIn(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const path = join(dir, name);
    if ((await stat(path)).isDirectory()) { if (!['characterstudio','assets','licenses'].includes(name)) out.push(...await htmlIn(path)); }
    else if (name.endsWith('.html')) out.push(path);
  }
  return out;
}
const built = await htmlIn('dist');
const rel = p => p.replace(/^dist\//, '');
for (const page of ['index.html','opere.html','autori.html','provini.html','sala.html','admin.html','avatar-lab.html','autore/marta.html'])
  assert(built.includes(join('dist', page)), `Missing page: ${page}`);
for (const page of ['museo-precedente.html','corridor-credits.html','about.html','contact.html'])
  assert(!built.includes(join('dist', page)), `Old page must stay out of the build: ${page}`);
for (const path of ['dist/images/palazzo','dist/archivio','dist/bozze','dist/data/artists'])
  assert.equal(await exists(path), false, `Excluded from the build: ${path}`);
const edizioni = JSON.parse(await readFile('data/edizioni.json','utf8')).edizioni;
assert.equal(built.includes('dist/edizioni.html'), edizioni.length > 0, 'Edizioni appears only with data');
const autori = JSON.parse(await readFile('data/autori.json','utf8'));
for (const ospite of autori.ospiti || []) assert.equal(await exists(`dist/autore/${ospite.id}.html`), ospite.autorizzazione === true, `Guest ${ospite.id} only with autorizzazione:true`);
// Testi che sembravano generati e nomi di file: mai pubblicati.
const vietati = [/_MG_\d+/, /abitare lo sguardo/i, /ONE MUSE/i, /MANY WORLDS/i, /Lo spazio, lo sguardo/i, /Un luogo da attraversare/i, /Il corpo, un altro linguaggio/i, /\[da scrivere\]/i, /\[titolo/i, /\[nome/i];
for (const page of built) {
  const html = await readFile(page, 'utf8');
  if (!/admin|avatar-lab/.test(page)) for (const v of vietati) assert(!v.test(html), `${rel(page)}: unpublished text ${v}`);
  const base = page.split('/').slice(0, -1).join('/');
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|#|data:)/.test(url)) continue;
    const path = url.split(/[?#]/)[0];
    assert(await exists(path.startsWith('/') ? join('dist', path) : join(base, path)), `${rel(page)}: broken link ${url}`);
  }
  for (const [, set] of html.matchAll(/srcset="([^"]+)"/g))
    for (const part of set.split(',')) { const path = part.trim().split(' ')[0]; assert(await exists(path.startsWith('/') ? join('dist', path) : join(base, path)), `${rel(page)}: srcset ${path}`); }
}
for (const page of built.filter(p => p.includes('/opera/'))) {
  const html = await readFile(page, 'utf8');
  assert(/Richiedi informazioni/.test(html) && /<dt>Fotografia<\/dt>/.test(html) && /<dt>Serie<\/dt>/.test(html), `${rel(page)}: gallery label`);
}
const ingresso = await readFile('dist/index.html', 'utf8');
assert(/Guarda le opere/.test(ingresso) && /Entra nelle sale/.test(ingresso), 'Entrance offers works and rooms');
assert(/og:image/.test(ingresso) && await exists('dist/og-image.jpg'), 'Open Graph image');
assert(!/<script[^>]*type="module"/.test(ingresso) && !/three/i.test(ingresso), 'The entrance loads no 3D');
console.log(`${built.length} pagine pubblicate: collegamenti, testi non pubblicabili, cartellini, esclusioni.`);

// Validate the actual deploy artifact, not only the editable source tree.
const meta = JSON.parse(await readFile('build-meta.json','utf8'));
const report = JSON.parse(await readFile('build-report.json','utf8'));
const salaHtml = await readFile('dist/sala.html','utf8');
for (const [path, output] of Object.entries(meta.outputs)) {
  await access(path);
  for (const ref of output.imports) {
    assert.equal(!!ref.external,false,`No unresolved production import: ${ref.path}`);
    await access(ref.path);
  }
}
assert(!report.initial.includes(report.scena), 'The 3D scene stays out of the initial room payload');
assert(!salaHtml.includes(report.scena.replace('dist/','')), 'Do not preload the 3D scene');
assert(report.initialJsGzipBytes < 20000, 'The room entrance stays small until «Entra»');
const avatarRuntime = Object.entries(meta.outputs).find(([, output]) => output.entryPoint === 'vendor/avatar-runtime.js')?.[0];
if (avatarRuntime) assert(!report.initial.includes(avatarRuntime), 'Avatar runtime stays outside the initial payload');
assert(!salaHtml.includes('atelier-v1.glb'), 'Fetch the detailed avatar only when selected');
assert((await readFile('dist/avatars/atelier-v1.glb')).length < (await readFile('avatars/atelier-v1.glb')).length, 'Publish the compressed avatar; decoded geometry and rig are verified in optimized-avatar.test.mjs');
await access('dist/avatars/LICENSE.txt');
await access('dist/licenses/three-vrm-LICENSE.txt');
const optimizedCatalogue = JSON.parse(await readFile('dist/data/catalogue.json','utf8'));
if (liveCatalogue) {
  assert.equal(optimizedCatalogue.works.length,0);
  for (const path of ['dist/images/optimized','dist/models']) await assert.rejects(access(path),{code:'ENOENT'});
}
for (const work of data.works) await assert.rejects(access(`dist/${work.image}`),{code:'ENOENT'});
const engineOwners = Object.values(meta.outputs).filter(output => output.inputs?.['vendor/three.core.js']);
assert.equal(engineOwners.length,1,'One shared Three engine across rendering modes');
console.log('Production imports, shared engine, 3D on demand and exclusion of master photographs verified.');

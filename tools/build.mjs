import {optimizeAvatar} from './optimize-avatar.mjs';
import { optimizePhotos } from './optimize-photos.mjs';
import { buildARModel } from './build-ar-model.mjs';
import { prepareVendor } from './vendor.mjs';
import { costruisciFacciata } from './facciata.mjs';
import { cuociLuce } from './cuoci-luce.mjs';
import { build } from 'esbuild';
import { resolve as resolvePath } from 'node:path';
import { cp, mkdir, rm, readFile, writeFile, readdir, access } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { validatePublishingConfig } from '../js/publishing.js';
// Dicembre 2026: la facciata 2D («Carta bianca») è l'ingresso; l'edificio 3D («Plastico»: hall, promenade, sale) sta in sala.html.
// Il vecchio museo (palazzo barocco, dipinti antichi, sala Plozzer) resta nel repository in
// museo-precedente.html e js/museum/, ma NON entra nella build. archivio/ e bozze/ non entrano mai.
const publishing = validatePublishingConfig(JSON.parse(await readFile('data/publishing.json','utf8')));
const liveCatalogue=publishing.enabled && publishing.liveCatalogue !== false;
await rm('dist', { recursive:true, force:true });
await mkdir('dist', { recursive:true });
await prepareVendor();
if(!liveCatalogue)await buildARModel();
// Publish display derivatives only. Masters stay outside the deployment.
for (const path of ['avatars/atelier-v1.glb','avatars/LICENSE.txt','data/experience.json','data/publishing.json',...(!liveCatalogue?['models/kavyar-01.glb']:[]),'images/site/favicon-32.png','images/site/apple-touch-icon.png','images/site/brand-original.svg']) {
  await mkdir(`dist/${path.substring(0,path.lastIndexOf('/'))}`, {recursive:true});
  await cp(path,`dist/${path}`,{recursive:true});
}
const avatarOptimization=await optimizeAvatar('avatars/atelier-v1.glb','dist/avatars/atelier-v1.glb');
console.log('Avatar compression:',JSON.stringify(avatarOptimization));
const optimized = liveCatalogue ? {catalogue:{works:[],collections:[],hero:''},report:[]} : await optimizePhotos(JSON.parse(await readFile('data/catalogue.json','utf8')));
await writeFile('dist/data/catalogue.json',JSON.stringify(optimized.catalogue,null,2));
await writeFile('photo-optimization-report.json',JSON.stringify(optimized.report,null,2));

// Facciata 2D: pagine statiche, immagini 320/768/1536, og-image, dati per le sale.
const facciata = await costruisciFacciata({ dist:'dist' });
// Sale: la luce cotta per l'edificio di questa build e le texture procedurali delle superfici (dopo «Entra»).
const luce = await cuociLuce({ dist:'dist' });
await cp('images/sale','dist/images/sale',{recursive:true});
console.log(`Luce delle sale: ${luce.W}×${luce.H}, ${luce.byte} byte, ${luce.ms} ms.`);

const result = await build({
  entryPoints:['js/sala/sala.js','css/sala.css','js/admin.js','css/admin.css','js/avatar-lab.js','css/avatar-lab.css'],
  outdir:'dist/assets', outbase:'.', entryNames:'[name]-[hash]', chunkNames:'chunk-[hash]', assetNames:'fonts/[name]-[hash]',
  loader:{'.woff2':'file'},
  bundle:true, splitting:true, format:'esm', minify:true, target:'es2022',
  metafile:true, legalComments:'linked',
  // n8ao e i passaggi di three/examples usano la stessa copia di three.js della scena
  plugins:[{ name:'una-sola-three', setup(b){ b.onResolve({ filter:/^three$/ }, () => ({ path: resolvePath('vendor/three.module.js') })); } }],
});
const outputs = result.metafile.outputs;
const outputFor = entry => Object.keys(outputs).find(key => outputs[key].entryPoint===entry);
const sala = outputFor('js/sala/sala.js'), salaCss = outputFor('css/sala.css');
const scena = Object.keys(outputs).find(key => Object.keys(outputs[key].inputs||{}).includes('js/sala/scena.js'));
if (!sala || !salaCss || !scena) throw new Error('A required room component is missing from the build');
const initial = new Set();
function collect(path) {
  if (initial.has(path)) return;
  initial.add(path);
  for (const ref of outputs[path].imports) if (ref.kind !== 'dynamic-import' && !ref.external) collect(ref.path);
}
collect(sala);
if (initial.has(scena)) throw new Error('The 3D scene must load only after «Entra»');
const url = path => path.replace(/^dist\//,'');
const salaHtml = (await readFile('sala.html','utf8'))
  .replace('src="js/sala/sala.js"',`src="${url(sala)}"`).replace('href="css/sala.css"',`href="${url(salaCss)}"`)
  .replace('src="facciata/logo.webp"',`src="${facciata.logo}" srcset="${facciata.logo} 1x, ${facciata.logo2x} 2x"`);
await writeFile('dist/sala.html',salaHtml);
const admin = (await readFile('admin.html','utf8')).replace('src="js/admin.js"',`src="${url(outputFor('js/admin.js'))}"`).replace('href="css/admin.css"',`href="${url(outputFor('css/admin.css'))}"`);
await writeFile('dist/admin.html',admin);
// Once the private archive is activated, old static photographs and AR models
// must not bypass a withdrawal from the live catalogue.
if (liveCatalogue) {
  await rm('dist/images/optimized',{recursive:true,force:true});
  await rm('dist/models',{recursive:true,force:true});
  await writeFile('dist/data/catalogue.json', JSON.stringify({works:[],collections:[]}));
  await writeFile('dist/data/experience.json', JSON.stringify({...JSON.parse(await readFile('data/experience.json','utf8')),offers:{},arModels:{}}));
}
await mkdir('dist/licenses',{recursive:true});
await cp('ar-runtime/node_modules/@google/model-viewer/LICENSE','dist/licenses/model-viewer-LICENSE.txt').catch(()=>{});
await cp('ar-runtime/node_modules/three/LICENSE','dist/licenses/AR-THREE-LICENSE.txt').catch(()=>{});
for (const name of await readdir('vendor')) if (name.endsWith('LICENSE.txt')) await cp(`vendor/${name}`,`dist/licenses/${name}`);
for (const name of ['BigShoulders-OFL.txt','InstrumentSans-OFL.txt']) await cp(`facciata/fonts/${name}`,`dist/licenses/${name}`);
// Indicizzazione: le pagine pubbliche sì, l'atelier e i laboratori no.
const pubbliche = ['', 'opere.html', 'autori.html', 'provini.html', ...(facciata.mostraEdizioni?['edizioni.html']:[]), 'sala.html', ...facciata.autori.map(a=>`autore/${a.id}.html`), ...[...facciata.opere.values()].map(o=>`opera/${o.slug}.html`)];
await writeFile('dist/robots.txt',`User-agent: *\nDisallow: /admin\nDisallow: /admin.html\nDisallow: /avatar-lab.html\nDisallow: /characterstudio/\nSitemap: ${facciata.sito.url}/sitemap.xml\n`);
await writeFile('dist/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pubbliche.map(p=>`<url><loc>${facciata.sito.url}/${p}</loc></url>`).join('\n')}\n</urlset>\n`);
let bytes=0,gzip=0;
for(const path of initial) {const buffer=await readFile(path);bytes+=buffer.length;gzip+=gzipSync(buffer).length;}
await writeFile('build-meta.json',JSON.stringify(result.metafile,null,2));
await writeFile('build-report.json',JSON.stringify({initialJsBytes:bytes,initialJsGzipBytes:gzip,initialJsFiles:initial.size,initial:[...initial],sala,scena,salaCss},null,2));
console.log(`Sale: ${initial.size} file JS iniziali, ${bytes} byte (${gzip} gzip); scena 3D su richiesta.`);

try { await access('integrations/characterstudio'); await cp('integrations/characterstudio','dist/characterstudio',{recursive:true}); }
catch { console.warn('CharacterStudio non preparato: il laboratorio avatar rimanda all’editor originale.'); }
const lab=(await readFile('avatar-lab.html','utf8')).replace('src="js/avatar-lab.js"',`src="${url(outputFor('js/avatar-lab.js'))}"`).replace('href="css/avatar-lab.css"',`href="${url(outputFor('css/avatar-lab.css'))}"`);
await writeFile('dist/avatar-lab.html',lab);

// Facciata 2D «Carta bianca»: ingresso, galleria a capitoli, cartellini, autori, provini, edizioni.
// Pagine statiche generate in build: niente three.js, niente librerie, immagini a misura dello schermo.
// Fonte delle foto: il catalogo live (Supabase, sola lettura). La scelta dei capitoli sta in data/selezione.json.
import { readFile, writeFile, mkdir, access, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';

export const LARGHEZZE = [320, 768, 1536];
const CACHE = process.env.UA_CACHE || 'node_modules/.cache/ua-opere';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Un campo dell'autore si pubblica solo se è scritto davvero: niente segnaposto, niente «da scrivere».
export const scritto = v => {
  if (v == null) return '';
  if (typeof v === 'object') return v.da_scrivere ? '' : scritto(v.valore ?? v.titolo);
  const s = String(v).trim();
  return /^\[.*\]$/.test(s) ? '' : s;
};
// Nomi di file della macchina fotografica: non sono titoli.
export const titoloGrezzo = t => !t || /^(_?MG_|IMG_|DSC_?|DSCF|_DSC)\d+/i.test(String(t).trim()) || /\.(jpe?g|png|webp|tiff?)$/i.test(String(t));
export const breve = id => String(id).slice(0, 8);

async function leggiJSON(path) { return JSON.parse(await readFile(path, 'utf8')); }

/** Catalogo live in sola lettura; se non risponde, l'istantanea in data/catalogo-live.json. */
export async function caricaCatalogo({ offline = !!process.env.UA_OFFLINE, fetchImpl = fetch } = {}) {
  const istantanea = await leggiJSON('data/catalogo-live.json');
  const pubblicazione = await leggiJSON('data/publishing.json');
  if (offline || !pubblicazione.enabled || pubblicazione.liveCatalogue === false) return { opere: istantanea.opere, fonte: 'istantanea' };
  try {
    const r = await fetchImpl(pubblicazione.catalogueUrl, { headers: { apikey: pubblicazione.publishableKey }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Error(String(r.status));
    const live = await r.json();
    if (!Array.isArray(live.works)) throw Error('catalogo non valido');
    const note = new Map(istantanea.opere.map(o => [o.id, o]));
    const opere = live.works.map(w => ({ ...note.get(w.id), id: w.id, file: note.get(w.id)?.file || w.title, credito: w.credit, titolo_live: w.title, descrizione_live: w.description || '', sorgente: w.image }));
    return { opere, fonte: 'live' };
  } catch (e) {
    console.warn(`Catalogo live non raggiungibile (${e.message}): uso l'istantanea del ${istantanea.presa}.`);
    return { opere: istantanea.opere, fonte: 'istantanea' };
  }
}

/** Modello del sito: puro, senza rete né disco (testato in tests/facciata.test.mjs). */
export function componi({ catalogo, selezione, autori, edizioni = { edizioni: [] }, sito }) {
  const comune = selezione.opere?._comune || {};
  const tuttiAutori = [...autori.autori, ...(autori.ospiti || []).map(o => ({ ...o, ruolo: 'ospite' }))];
  // Gli ospiti esistono sul sito solo con autorizzazione esplicita.
  const pubblici = tuttiAutori.filter(a => a.ruolo !== 'ospite' || a.autorizzazione === true);
  const autorePerCredito = new Map(pubblici.filter(a => a.credito_catalogo).map(a => [a.credito_catalogo, a]));
  const principale = pubblici.find(a => a.ruolo === 'autore');
  const perId = new Map(catalogo.map(o => [o.id, o]));
  const opere = new Map();
  const scheda = (o, capitolo, indice) => {
    const proprio = selezione.opere?.[o.id] || {};
    const autore = (capitolo && pubblici.find(a => a.id === capitolo.autore)) || autorePerCredito.get(o.credito) || principale;
    const titoloScelto = scritto(proprio.titolo) || (!titoloGrezzo(o.titolo_live) ? scritto(o.titolo_live) : '');
    return {
      id: o.id, slug: breve(o.id), file: o.file,
      larghezza: o.larghezza || 1024, altezza: o.altezza || 1536,
      titolo: titoloScelto || comune.titolo || 'Senza titolo',
      da_rinominare: !titoloScelto,
      autore: autore?.id, autoreNome: autore?.nome,
      tecnica: scritto(proprio.tecnica) || scritto(comune.tecnica),
      anno: scritto(proprio.anno ?? comune.anno),
      edizione: scritto(proprio.edizione ?? comune.edizione),
      modella: scritto(proprio.modella ?? comune.modella),
      mua: scritto(proprio.mua ?? comune.mua),
      alt: scritto(proprio.alt) || scritto(comune.alt) || 'Fotografia',
      capitolo: capitolo?.id || null, indice, sorgente: o.sorgente || null,
    };
  };
  const capitoli = [];
  for (const c of selezione.capitoli || []) {
    const autore = pubblici.find(a => a.id === c.autore);
    if (!autore) continue;                       // ospite senza autorizzazione: il capitolo non esiste
    const ids = c.opere.map(x => typeof x === 'string' ? x : x.id).filter(id => perId.has(id) && !opere.has(id));
    if (!ids.length) continue;                    // niente capitoli vuoti
    const cap = { id: c.id, numero: c.numero, autore: autore.id, autoreNome: autore.nome, serie: scritto(c.serie), anno: scritto(c.serie?.anno), testo: scritto(c.testo), opere: [] };
    ids.forEach((id, i) => { const s = scheda(perId.get(id), cap, i); opere.set(id, s); cap.opere.push(id); });
    capitoli.push(cap);
  }
  const provini = catalogo.filter(o => !opere.has(o.id)).sort((a, b) => String(a.file).localeCompare(String(b.file))).map(o => { const s = scheda(o, null, null); opere.set(o.id, s); return o.id; });
  const copertina = opere.has(selezione.copertina) ? selezione.copertina : (capitoli[0]?.opere[0] || provini[0]);
  const listino = (edizioni.edizioni || []).filter(e => opere.has(e.opera));
  return { sito, autori: pubblici, capitoli, provini, opere, copertina, edizioni: listino, mostraEdizioni: listino.length > 0 };
}

/** Dati per l'edificio 3D: solo ciò che serve, niente indirizzi Supabase.
 *  Capitoli (una sala ciascuno), Provini (una sala), copertina per la hall, sale «in allestimento». */
export function datiSale(m) {
  const sceltaOpera = o => ({ slug: o.slug, titolo: o.titolo, autoreNome: o.autoreNome, tecnica: o.tecnica, larghezza: o.larghezza, altezza: o.altezza, alt: o.alt, modella: o.modella || '', mua: o.mua || '', capitolo: o.capitolo || null });
  const conCapitolo = new Set(m.capitoli.map(c => c.autore));
  const allestimento = m.autori.filter(a => a.ruolo !== 'autore' && a.ruolo !== 'ospite' && !conCapitolo.has(a.id)).map(a => ({ id: a.id, titolo: a.nome }));
  // Gli ospiti hanno una sala comune: finché nessuno ha opere autorizzate resta chiusa, senza nomi.
  if (!m.autori.some(a => a.ruolo === 'ospite' && conCapitolo.has(a.id))) allestimento.push({ id: 'ospiti', titolo: 'Ospiti' });
  return {
    capitoli: m.capitoli.map(c => ({ id: c.id, numero: c.numero, serie: c.serie || '', titolo: nomeCapitolo(c), autore: c.autore, autoreNome: c.autoreNome, opere: c.opere })),
    provini: m.provini,
    copertina: m.copertina || null,
    allestimento,
    opere: Object.fromEntries([...m.opere.values()].map(o => [o.id, sceltaOpera(o)])),
    autori: m.autori.map(a => ({ id: a.id, nome: a.nome, figurina: a.figurina || null })),
    // account degli Incontri che vedono la propria figurina in rosso (autori): da configurare in data/autori.json
    account: m.autori.map(a => a.account_incontri).filter(Boolean),
    // elenco «Arredi» con i marchi: spento finché il gruppo Alivar non lo autorizza (data/sito.json)
    arredi: { elenco: m.sito?.arredi?.elenco === true },
  };
}

// ---------- HTML ----------
const img = (m, o, { sizes = '100vw', lazy = true, cls = '', max = 1536 } = {}) => {
  const ws = LARGHEZZE.filter(w => w <= Math.max(max, 320));
  const src = w => `${m.base}opere/img/${o.slug}-${w}.webp`;
  const vera = w => Math.min(w, o.larghezza);
  const h = Math.round(o.altezza / o.larghezza * 1000);
  return `<img${cls ? ` class="${cls}"` : ''} src="${src(ws.includes(768) ? 768 : ws[0])}" srcset="${ws.filter((w, i) => i === 0 || vera(w) > vera(ws[i - 1])).map(w => `${src(w)} ${vera(w)}w`).join(', ')}" sizes="${sizes}" width="1000" height="${h}" alt="${esc(o.alt)}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async">`;
};

function pagina(m, { percorso, titolo, descrizione, corpo, classe = '', immagineOG, corrente }) {
  const base = '../'.repeat(percorso.split('/').length - 1);
  const url = `${m.sito.url}/${percorso === 'index.html' ? '' : percorso}`;
  const og = immagineOG || `${m.sito.url}/og-image.jpg`;
  const voce = (href, testo, id) => `<a href="${base}${href}"${corrente === id ? ' aria-current="page"' : ''}>${testo}</a>`;
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(titolo)}</title>
<meta name="description" content="${esc(descrizione)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(m.sito.nome)}">
<meta property="og:title" content="${esc(titolo)}">
<meta property="og:description" content="${esc(descrizione)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:image:alt" content="${esc(m.sito.nome)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="${base}images/site/favicon-32.png" sizes="32x32">
<link rel="preload" href="${base}${m.fonts.titolo}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}${m.css}">
</head>
<body class="${classe}">
<a class="salta" href="#contenuto">Vai al contenuto</a>
<header class="testata">
<a class="marchio" href="${base}index.html"><img src="${base}${m.logo}" srcset="${base}${m.logo} 1x, ${base}${m.logo2x} 2x" width="120" height="44" alt="We are UnconventionArt, pagina iniziale"></a>
<nav aria-label="Sezioni">${voce('opere.html', 'Opere', 'opere')}${voce('autori.html', 'Autori', 'autori')}${voce('provini.html', 'Provini', 'provini')}${m.mostraEdizioni ? voce('edizioni.html', 'Edizioni', 'edizioni') : ''}${voce('sala.html', 'Sale', 'sala')}</nav>
</header>
<main id="contenuto">
${corpo(base)}
</main>
<footer class="piede"><span>${esc(m.sito.nome)}</span><span>${m.richiesta ? `<a href="${esc(m.richiesta(''))}">Contatti</a>` : ''}${m.sito.instagram ? ` · <a href="${esc(m.sito.instagram)}" rel="noopener">Instagram</a>` : ''}</span></footer>
</body>
</html>
`;
}

const riga = (m, o) => `<p class="riga"><span class="autore">${esc(o.autoreNome)}</span><span class="titolo${o.da_rinominare ? ' convenzione' : ''}">${esc(o.titolo)}</span></p>`;
const tessera = (m, o, base, sizes) => `<figure class="opera ${o.larghezza > o.altezza ? 'l' : 'p'}"><a href="${base}opera/${o.slug}.html">${img({ ...m, base }, o, { sizes })}</a><figcaption>${riga(m, o)}</figcaption></figure>`;
const nomeCapitolo = c => `Capitolo ${c.numero}${c.serie ? ` · ${c.serie}` : ''}`;

export function pagine(m) {
  const out = new Map();
  const O = id => m.opere.get(id);
  const cop = O(m.copertina);
  const descr = `Fotografie di ${m.autori.map(a => a.nome).join(', ')}.`;
  // ingresso: una foto, il nome, due scelte. Niente 3D.
  out.set('index.html', pagina(m, {
    percorso: 'index.html', titolo: m.sito.nome, descrizione: descr, classe: 'p-ingresso',
    corpo: base => `<h1 class="nascosto">${esc(m.sito.nome)}</h1>
<section class="ingresso">
<figure><a href="${base}opera/${cop.slug}.html">${img({ ...m, base }, cop, { lazy: false, sizes: '(min-width:900px) 60vw, 100vw' })}</a></figure>
<div class="lato">
<p class="cartiglio"><span class="autore grande">${esc(cop.autoreNome)}</span><span class="titolo convenzione">${esc(cop.titolo)}</span></p>
<p class="scelte"><a class="btn pieno" href="${base}opere.html">Guarda le opere</a><a class="btn" href="${base}sala.html">Entra nelle sale</a></p>
<p class="chi">${m.autori.map(a => `<a href="${base}autore/${a.id}.html">${esc(a.nome)}</a>`).join(' · ')}</p>
</div>
</section>
<script src="${base}${m.ingressoJs}" defer></script>`,
  }));
  // galleria: capitoli per serie e per autore, l'autore sotto ogni opera
  const soglia = (c, base) => `<header class="soglia" id="${c.id}"><a href="${base}autore/${c.autore}.html" class="autore">${esc(c.autoreNome)}</a><small>${esc(nomeCapitolo(c))}${c.anno ? ` · ${esc(c.anno)}` : ''} · ${c.opere.length} opere</small></header>`;
  out.set('opere.html', pagina(m, {
    percorso: 'opere.html', titolo: `Opere · ${m.sito.nome}`, descrizione: descr, corrente: 'opere',
    corpo: base => `<h1 class="pagina-titolo">Opere</h1>
<nav class="filtri" aria-label="Capitoli e autori"><a href="#contenuto" aria-current="true">Tutti</a>${m.capitoli.map(c => `<a href="#${c.id}">${esc(c.autoreNome)} · ${esc(c.numero)}</a>`).join('')}${m.autori.filter(a => !m.capitoli.some(c => c.autore === a.id)).map(a => `<a href="${base}autore/${a.id}.html">${esc(a.nome)}</a>`).join('')}<a href="${base}provini.html">Provini</a></nav>
${m.capitoli.map(c => `<section class="capitolo" aria-labelledby="t-${c.id}">${soglia(c, base).replace('<header class="soglia"', `<header class="soglia" aria-describedby="t-${c.id}"`)}<h2 class="nascosto" id="t-${c.id}">${esc(c.autoreNome)}, ${esc(nomeCapitolo(c))}</h2>${c.testo ? `<p class="testo">${esc(c.testo)}</p>` : ''}
<div class="parete">${c.opere.map(id => tessera(m, O(id), base, '(min-width:900px) 420px, 100vw')).join('\n')}</div>
<p class="avanti"><a href="${base}sala.html#capitolo=${c.id}">Vedi il capitolo in sala</a></p></section>`).join('\n')}
<p class="rimando"><a href="${base}provini.html">Provini · altre ${m.provini.length} fotografie</a></p>`,
  }));
  // pagina dell'opera: cartellino da galleria
  const richiesta = o => m.richiesta(`${o.titolo} · ${o.autoreNome} · rif. ${o.slug}`);
  for (const o of m.opere.values()) {
    const cap = m.capitoli.find(c => c.id === o.capitolo);
    const vicini = cap ? cap.opere : m.provini, i = vicini.indexOf(o.id);
    const prima = O(vicini[i - 1]), dopo = O(vicini[i + 1]);
    const ed = m.edizioni.filter(e => e.opera === o.id);
    out.set(`opera/${o.slug}.html`, pagina(m, {
      percorso: `opera/${o.slug}.html`, titolo: `${o.titolo} · ${o.autoreNome}`, descrizione: `${o.titolo}, ${o.autoreNome}. ${cap ? nomeCapitolo(cap) : 'Provini'}.`,
      immagineOG: `${m.sito.url}/opere/img/${o.slug}-768.webp`, corrente: cap ? 'opere' : 'provini', classe: 'p-opera',
      corpo: base => `<article class="opera-pag">
<figure class="stampa">${img({ ...m, base }, o, { lazy: false, sizes: '(min-width:900px) 62vw, 100vw' })}</figure>
<aside>
<div class="cartellino">
<p class="autore"><a href="${base}autore/${o.autore}.html">${esc(o.autoreNome)}</a></p>
<h1 class="${o.da_rinominare ? 'convenzione' : ''}">${esc(o.titolo)}${o.anno ? `, ${esc(o.anno)}` : ''}</h1>
<dl>
<dt>Fotografia</dt><dd>${esc(o.autoreNome)}</dd>
${o.modella ? `<dt>Modella</dt><dd>${esc(o.modella)}</dd>` : ''}
${o.mua ? `<dt>Trucco e body painting</dt><dd>${esc(o.mua)}</dd>` : ''}
<dt>Serie</dt><dd>${cap ? `<a href="${base}opere.html#${cap.id}">${esc(nomeCapitolo(cap))}</a> · ${i + 1} di ${vicini.length}` : `<a href="${base}provini.html">Provini</a>`}</dd>
${o.tecnica ? `<dt>Tecnica</dt><dd>${esc(o.tecnica)}</dd>` : ''}
${o.edizione ? `<dt>Edizione</dt><dd>${esc(o.edizione)}</dd>` : ''}
${ed.map(e => `<dt>Stampa</dt><dd>${esc([e.formato, e.carta, e.tiratura && `tiratura ${e.tiratura}`].filter(Boolean).join(' · '))}${e.prezzo ? ` · ${esc(e.prezzo)}` : ' · prezzo su richiesta'}</dd>`).join('')}
</dl>
</div>
<p class="azioni"><a class="btn pieno" href="${esc(richiesta(o))}">Richiedi informazioni</a><a class="btn" href="${base}sala.html#opera=${o.id}">Vedila in sala</a></p>
<nav class="passi" aria-label="Opere vicine">${prima ? `<a href="${base}opera/${prima.slug}.html" rel="prev">← Precedente</a>` : '<span></span>'}<a href="${base}${cap ? `opere.html#${cap.id}` : 'provini.html'}">Indice</a>${dopo ? `<a href="${base}opera/${dopo.slug}.html" rel="next">Successiva →</a>` : '<span></span>'}</nav>
</aside>
</article>`,
    }));
  }
  // provini: il resto della seduta, piccolo, come un foglio di contatti
  out.set('provini.html', pagina(m, {
    percorso: 'provini.html', titolo: `Provini · ${m.sito.nome}`, descrizione: descr, corrente: 'provini',
    corpo: base => `<h1 class="pagina-titolo">Provini</h1>
<p class="intro">${m.provini.length} fotografie fuori dai capitoli.</p>
<ol class="provini">${m.provini.map(id => { const o = O(id); return `<li><a href="${base}opera/${o.slug}.html">${img({ ...m, base }, o, { sizes: '(min-width:900px) 160px, 33vw', max: 320 })}<span class="nascosto">${esc(o.titolo)}, ${esc(o.autoreNome)}</span></a></li>`; }).join('')}</ol>`,
  }));
  // autori
  out.set('autori.html', pagina(m, {
    percorso: 'autori.html', titolo: `Autori · ${m.sito.nome}`, descrizione: descr, corrente: 'autori',
    corpo: base => `<h1 class="pagina-titolo">Autori</h1><ul class="elenco-autori">${m.autori.map(a => `<li><a href="${base}autore/${a.id}.html"><span class="autore">${esc(a.nome)}</span><small>${a.ruolo === 'ospite' ? 'Ospite' : ''}${m.capitoli.filter(c => c.autore === a.id).length ? ` ${m.capitoli.filter(c => c.autore === a.id).map(nomeCapitolo).join(', ')}` : ''}</small></a></li>`).join('')}</ul>`,
  }));
  for (const a of m.autori) {
    const suoi = m.capitoli.filter(c => c.autore === a.id), bio = scritto(a.biografia);
    out.set(`autore/${a.id}.html`, pagina(m, {
      percorso: `autore/${a.id}.html`, titolo: `${a.nome} · ${m.sito.nome}`, descrizione: `${a.nome}. ${m.sito.nome}.`, corrente: 'autori',
      corpo: base => `<header class="soglia autore-testa"><h1 class="autore">${esc(a.nome)}</h1>${a.ruolo === 'ospite' ? '<small>Ospite</small>' : ''}</header>
${bio ? `<p class="testo">${esc(bio)}</p>` : ''}
${suoi.length ? suoi.map(c => `<section class="capitolo"><h2 class="cap-titolo">${esc(nomeCapitolo(c))} · ${c.opere.length} opere</h2><div class="parete">${c.opere.map(id => tessera(m, O(id), base, '(min-width:900px) 420px, 100vw')).join('\n')}</div></section>`).join('') : '<p class="intro">Non ci sono ancora opere pubblicate.</p>'}
${a.sito ? `<p class="rimando"><a href="${esc(a.sito)}" rel="noopener">Sito di ${esc(a.nome)}</a></p>` : ''}`,
    }));
  }
  if (m.mostraEdizioni) out.set('edizioni.html', pagina(m, {
    percorso: 'edizioni.html', titolo: `Edizioni · ${m.sito.nome}`, descrizione: descr, corrente: 'edizioni',
    corpo: base => `<h1 class="pagina-titolo">Edizioni</h1><table class="listino"><thead><tr><th scope="col">Opera</th><th scope="col">Formato</th><th scope="col">Tiratura</th><th scope="col">Prezzo</th></tr></thead><tbody>${m.edizioni.map(e => { const o = O(e.opera); return `<tr><td><a href="${base}opera/${o.slug}.html">${esc(o.titolo)}</a> · ${esc(o.autoreNome)}</td><td>${esc(e.formato || '')}</td><td>${esc(e.tiratura || '')}</td><td>${e.prezzo ? esc(e.prezzo) : 'Su richiesta'}</td></tr>`; }).join('')}</tbody></table>`,
  }));
  return out;
}

// ---------- immagini ----------
async function originale(o, sharpCache) {
  const file = join(CACHE, `${o.id}.jpg`);
  try { await access(file); return await readFile(file); } catch {}
  const pubblicazione = await leggiJSON('data/publishing.json');
  const url = o.sorgente || `${pubblicazione.supabaseUrl}/functions/v1/gallery-public/image/${o.id}?apikey=${encodeURIComponent(pubblicazione.publishableKey)}`;
  for (let tentativo = 0; tentativo < 3; tentativo++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw Error(String(r.status));
      const buf = Buffer.from(await r.arrayBuffer());
      await mkdir(CACHE, { recursive: true }); await writeFile(file, buf);
      return buf;
    } catch (e) { if (tentativo === 2) throw Error(`Foto ${o.slug} non scaricabile: ${e.message}`); }
  }
}

async function derivate(m, dist) {
  const sharp = (await import('sharp')).default;
  await mkdir(join(dist, 'opere/img'), { recursive: true });
  const opere = [...m.opere.values()];
  let i = 0;
  const lavora = async () => {
    while (i < opere.length) {
      const o = opere[i++];
      const sorgente = await originale(o);
      const meta = await sharp(sorgente).metadata();
      o.larghezza = meta.width; o.altezza = meta.height;
      for (const w of LARGHEZZE) {
        // i tre file esistono sempre (la sala chiede «-1536» per la versione grande); mai ingranditi
        await sharp(sorgente).rotate().resize({ width: Math.min(w, meta.width) }).webp({ quality: w <= 320 ? 70 : 78, effort: 5 }).toFile(join(dist, `opere/img/${o.slug}-${w}.webp`));
      }
    }
  };
  await Promise.all([lavora(), lavora(), lavora(), lavora()]);
  // Immagine di condivisione 1200×630: la copertina su bianco, senza testo.
  const cop = m.opere.get(m.copertina), src = await originale(cop);
  const foto = await sharp(src).resize({ height: 630, width: 1200, fit: 'inside' }).toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#ffffff' } }).composite([{ input: foto, gravity: 'center' }]).jpeg({ quality: 82, mozjpeg: true }).toFile(join(dist, 'og-image.jpg'));
}

const impronta = buf => createHash('sha256').update(buf).digest('hex').slice(0, 10);
async function conImpronta(src, dist, cartella) {
  const buf = await readFile(src), nome = src.split('/').pop().replace(/(\.\w+)$/, `-${impronta(buf)}$1`);
  await mkdir(join(dist, cartella), { recursive: true }); await writeFile(join(dist, cartella, nome), buf);
  return `${cartella}/${nome}`;
}

/** Scrive in dist/ immagini derivate e pagine. Restituisce il modello (per la sala e i controlli). */
export async function costruisciFacciata({ dist = 'dist', offline } = {}) {
  const [{ opere: catalogo, fonte }, selezione, autori, edizioni, sito] = await Promise.all([
    caricaCatalogo({ offline }), leggiJSON('data/selezione.json'), leggiJSON('data/autori.json'), leggiJSON('data/edizioni.json'), leggiJSON('data/sito.json'),
  ]);
  const m = componi({ catalogo, selezione, autori, edizioni, sito });
  await derivate(m, dist);
  // caratteri e foglio di stile con impronta nel nome: cache lunga in /assets/
  const fonts = {};
  for (const f of ['BigShoulders-Bold', 'InstrumentSans-Regular', 'InstrumentSans-Italic', 'InstrumentSans-Bold']) fonts[f] = await conImpronta(`facciata/fonts/${f}.woff2`, dist, 'assets/fonts');
  let css = await readFile('facciata/carta.css', 'utf8');
  for (const [f, p] of Object.entries(fonts)) css = css.replaceAll(`fonts/${f}.woff2`, `/${p}`);
  const cssNome = `assets/carta-${impronta(Buffer.from(css))}.css`;
  await writeFile(join(dist, cssNome), css);
  m.css = cssNome; m.fonts = { titolo: fonts['BigShoulders-Bold'] };
  m.logo = await conImpronta('facciata/logo.webp', dist, 'assets'); m.logo2x = await conImpronta('facciata/logo@2x.webp', dist, 'assets');
  m.ingressoJs = await conImpronta('facciata/ingresso.js', dist, 'assets');
  const r = sito.richieste || {};
  m.richiesta = r.url ? (() => r.url) : r.email ? (oggetto => `mailto:${r.email}${oggetto ? `?subject=${encodeURIComponent(`Richiesta informazioni: ${oggetto}`)}` : ''}`) : null;
  for (const [percorso, html] of pagine(m)) {
    await mkdir(dirname(join(dist, percorso)), { recursive: true });
    await writeFile(join(dist, percorso), html);
  }
  const sale = datiSale(m);
  await writeFile(join(dist, 'data/sale.json'), JSON.stringify(sale));
  console.log(`Facciata: ${m.capitoli.length} capitoli, ${m.provini.length} provini, ${m.opere.size} opere (fonte: ${fonte}), ${pagine(m).size} pagine.`);
  return m;
}

# UnconventionArt

Spazio online per i progetti fotografici dell'autore, di Marta e di autori ospiti. Progetto personale, senza marchi di società.

Da dicembre 2026 il sito ha due parti:

- **Facciata e galleria 2D («Carta bianca»)**: pagine statiche generate in build. Ingresso con una foto, il nome, «Guarda le opere» ed «Entra nelle sale». Galleria divisa in capitoli per serie e per autore, cartellino da galleria per ogni opera, pagine degli autori, Provini ed Edizioni (questa compare solo se ci sono dati). Niente three.js e niente librerie: l'ingresso da telefono pesa circa 200 KB.
- **Sale 3D sociali («Plastico»)** in `sala.html`: una sala bianca per ogni capitolo, con stampe grandi e visitatori come figurine di gesso. Ognuno ha un colore personale; il rosso è dell'autore. Toccando una stampa ci si mette davanti all'opera. Si entra dopo la conferma dei 18 anni, e three.js si scarica solo dopo «Entra».

## Avvio

Richiede Node.js 20 o successivo.

```sh
npm ci --ignore-scripts
npm run build      # dist/: pagine, immagini 320/768/1536 px, sale
npm run check      # build + controlli + test
```

La build legge il catalogo live di Supabase **in sola lettura**: la funzione pubblica `gallery-public`, con la stessa chiave pubblicabile del sito. Scarica le foto pubblicate e ne ricava le versioni WebP da 320, 768 e 1536 px, più `og-image.jpg`. Se il catalogo non risponde, usa l'istantanea in `data/catalogo-live.json`, che contiene solo id e misure, nessuna immagine. `UA_OFFLINE=1` forza l'istantanea; le foto vengono comunque dalla cache in `node_modules/.cache/ua-opere`.

**Nota.** Le foto pubblicate entrano nella build. Ritirare un'opera dall'atelier la toglie dal catalogo live, ma dal sito statico sparisce solo alla build successiva (su Vercel basta un nuovo deploy). Le immagini hanno una cache del browser di un giorno.

## Dati (si cambiano qui, non in Supabase)

| File | Cosa contiene |
|---|---|
| `data/selezione.json` | capitoli (autore, serie, ordine delle opere), copertina, campi comuni. Ciò che non è in un capitolo va nei Provini. **Oggi è una proposta da confermare** (`SELEZIONE-PROPOSTA.md` nella cartella di lavoro). |
| `data/autori.json` | autore, Marta, ospiti. Un ospite compare **solo** con `"autorizzazione": true`. `account_incontri` indica l'account degli Incontri che vede la propria figurina in rosso. |
| `data/edizioni.json` | edizioni e prezzi. Vuoto: la pagina Edizioni non esiste. Niente prezzi inventati. |
| `data/sito.json` | indirizzo del sito e destinatario di «Richiedi informazioni» (mailto, oppure `richieste.url`). **Da verificare**: oggi unconventionart.com non riceve posta. |

**Titoli e testi.** I nomi di file come `_MG_5253` non si mostrano mai: il sito scrive «Senza titolo», come si usa in galleria, e nei dati resta `da_rinominare: true`. I testi sono dell'autore. Un campo vuoto, tra parentesi quadre o marcato `da_scrivere` non si pubblica. `tools/check.mjs` blocca la build se nelle pagine compaiono nomi di file o le frasi segnalate in revisione (per esempio «Un altro modo di abitare lo sguardo» o «ONE MUSE. MANY WORLDS.»).

## Codice

- `tools/facciata.mjs`: modello del sito (`componi`), pagine (`pagine`), immagini derivate. È testato in `tests/facciata.test.mjs`.
- `facciata/`: foglio di stile, caratteri locali (Big Shoulders e Instrument Sans, licenza OFL, in woff2 con i soli caratteri latini), logo.
- `js/sala/`: `sala.js` (ingresso alle sale e conferma dei 18 anni, circa 3 KB), `scena.js` (la sala, caricata su richiesta), `disposizione.js` (sale e posizioni, testato), `figurine.js`.
- Del motore precedente le sale riusano `controls.js` (tastiera, trascinamento, tocchi), `streaming.js` (al massimo 8 texture al telefono e 12 al computer, due caricamenti alla volta) e gli Incontri (`social-space.js`, `social-avatar.js`, chat, presenza, inviti). Negli Incontri l'editor dell'avatar diventa nome più colore della figurina, con gli stessi dati di prima (`outfit`), quindi senza modifiche al database. Edizioni e NFT sono nascosti.

## Prestazioni

Misure con Playwright, telefono 390×844, cache disattivata, server locale senza compressione:

| | Prima (UX-TECNICO.md) | Ora |
|---|---|---|
| Ingresso | 58 MB in 90 s, sullo stesso indirizzo del 3D | 205 KB, 9 richieste |
| Galleria (primo schermo) | - | 770 KB, immagini caricate solo avvicinandosi |
| Sale, prima di «Entra» | - | 76 KB |
| Sale, primo minuto | 58 MB | circa 1,1 MB |

Correzioni nel codice segnalato: in `js/museum/main.js` tolto `retainAll` (24 texture al tocco, 48 al computer, due alla volta) e le miniature passano dalla stessa cache. In `supabase/functions/gallery-public/handler.js` le immagini hanno `Cache-Control: public, max-age=300` più ETag, e `mobilePreview`/`thumbnail` chiedono le versioni `preview-768.jpg` e `preview-320.jpg`, con ritorno alla preview normale se mancano. **La funzione modificata non è stata pubblicata su Supabase** e l'atelier non crea ancora quelle versioni.

## Sicurezza degli Incontri

- **Iscrizione chiusa nell'interfaccia** (`ISCRIZIONE_APERTA = false` in `js/museum/social-space.js`): si entra solo con un account già abilitato, su invito, finché non ci sono informativa e parere legale. Resta da chiudere anche in Supabase (Authentication, «Allow new users to sign up»): l'impostazione oggi risulta aperta.
- **Bozza dell'informativa privacy** in `bozze/informativa-privacy.html`, marcata «BOZZA - da far validare». Non è collegata al sito e non entra nella build (`.vercelignore`).
- **Cancellazione dell'account e pulizia notturna** (messaggi oltre 48 ore, incontri scaduti, segnalazioni oltre 90 giorni) in `infra/delete-account.sql`. **Non è applicata in produzione.** Va rivista e lanciata solo dopo l'esportazione dello schema reale. È provata su un database simulato (`tests/delete-account.test.mjs`).
- Per questo lavoro **non è stata fatta nessuna scrittura su Supabase** e non è stata lanciata nessuna migrazione.

### Schema di produzione non presente nel repository

La migrazione di produzione **`artist_scoped_rooms`** (artisti, sale per artista, cartelle per utente, colonne `owner_user_id` e `room_slug`) **non è nel repository**: `supabase/artist-scoped-rooms.md` la descrive in quattro righe. Lo schema in `infra/` quindi non è quello reale, e le regole RLS in uso per artisti e archivi non si possono verificare dal codice. Va esportato con `supabase db dump --schema-only` in `supabase/migrations/` e verificato con i test PGlite già presenti.

## Intestazioni e indicizzazione

`vercel.json` aggiunge a tutte le pagine `nosniff`, `Referrer-Policy`, `Permissions-Policy` (microfono solo dal sito, per la voce) e `X-Frame-Options`. La facciata ha una Content-Security-Policy stretta, solo `self`. Su `sala.html` la stessa politica è in modalità «solo segnalazione», da rendere obbligatoria dopo una prova con gli Incontri attivi. La build scrive `robots.txt`, che esclude atelier e laboratori, e `sitemap.xml`. Ogni pagina ha i tag Open Graph con `og-image.jpg` 1200×630.

## Cosa resta fuori dalla build (non cancellato)

- **Il museo precedente**: palazzo barocco con i dipinti antichi, sala Simone Plozzer, dieci sale, sale chiuse e «previste», opzioni grafiche. La pagina è `museo-precedente.html` (l'ex `index.html`), il codice resta in `js/museum/`, le immagini in `images/palazzo/`. Si apre ancora in sviluppo locale. Nel CSS e nell'HTML sono corretti la sovrapposizione dei comandi al telefono (`css/museum.css`) e l'icona «foto intera», che ora è un SVG.
- `archivio/`: i 9 zip e le 7 vecchie pagine editoriali con i loro file (vedi `archivio/LEGGIMI.md`).
- `bozze/`: l'informativa da far validare.

## Note sul museo precedente

### Codice

- `js/museum/layout.js`: pianta unica condivisa, pareti, arredi e 200 postazioni.
- `architecture.js`: ambiente, istanze, illuminazione e fotografie.
- `navigation.js`: collisioni, griglia di navigazione A*, percorsi continui.
- `controls.js`: joystick, multitouch, tastiera e filtro del movimento.
- `streaming.js`: coda delle texture, priorità, limiti, errori e rilascio delle risorse.
- `main.js`: integrazione della scena, dialoghi, pianta e catalogo.
- `data/catalogue.json`: opere pubblicate, descrizioni e metadati.

### Fotografie disponibili

È pubblicata una fotografia Kavyar. L’album Lightroom contiene sei fotografie; le altre cinque non sono state importate perché l’esportazione non è disponibile nel flusso di lavoro corrente. Non vengono duplicate fotografie per riempire le sale, né pubblicate immagini di altri album per sostituirle.

Per aggiungere gli scatti Kavyar esportati, inserirli in `images/kavyar/` e in `data/catalogue.json`; le postazioni vengono assegnate automaticamente, fino a 200. `thumbnail` può indicare una versione ottimizzata, `image` resta la fotografia intera. `description`, `medium`, `year`, `edition` sono facoltativi. Il catalogo pubblico viene letto anche durante lo sviluppo locale.

### Verifiche

Build e controlli statici; test di multitouch e input a 30/60/120 Hz; raggiungibilità di tutte le 200 postazioni e dieci porte; collisioni con pareti e arredi; limite e concorrenza dello streaming su 200 opere simulate, smaltimento di caricamenti obsoleti e gestione degli errori. La costruzione delle geometrie è stata verificata con Three.js e 210 percorsi del controller sono stati simulati senza blocchi.

Questi controlli non misurano gli FPS effettivi e non equivalgono al collaudo visivo su iPhone. La verifica interattiva dell’anteprima resta condizionata dall’autenticazione Vercel non disponibile nella sessione di verifica.

### Studio del collezionista

Apri lo Studio dal footer: schede, guida editoriale con lettura locale facoltativa, prova sulla parete, anteprima 3D/AR su richiesta, capitoli e sala di visione. [Stato, configurazione e limiti del rilascio](docs/UPGRADE_RELEASE.md).

### Backend dedicato opzionale

Il servizio Node in `server/` aggiunge richieste dei collezionisti e un curatore AI configurabile, senza dipendenze npm aggiuntive. Rimane scollegato dalla galleria finché `services.apiBaseUrl` è `null`. Installazione Hetzner, conservazione dei contatti e configurazione dei servizi: [docs/HETZNER_BACKEND.md](docs/HETZNER_BACKEND.md). Nessun pagamento o mint automatico.

### Avatar, incontri e edizioni

Il pulsante **Incontri** apre la prima versione sociale: avatar personalizzabile, visite private su invito, chat e offerte. Stato effettivo, limiti e attivazione: [docs/SOCIAL_PLATFORM.md](docs/SOCIAL_PLATFORM.md).

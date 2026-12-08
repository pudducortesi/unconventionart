# Archivio

Materiale che non fa più parte del sito pubblicato. Spostato qui l'8 dicembre 2026, **niente è stato cancellato**: decide il titolare.
Questa cartella è esclusa dalla build (`tools/build.mjs` non la legge) e dal deploy (`.vercelignore`).

- `zip/`: i 9 archivi zip che stavano nella radice. Tre `montesino-cards-patch*.zip` sono copie identiche e riguardano Montesino, non la galleria; i due `v2-final-fix*.zip` sono identici; gli altri sono vecchie versioni del sito editoriale.
- `sito-editoriale/`: le 7 vecchie pagine HTML (about, collection, contact, editorial, exhibitions, journal, post) con i file usati solo da loro: `css/style.css`, `js/main.js`, `js/viewer.js`, `js/motion.js`, `data/exhibitions.json`, `data/journal.json`, `images/exhibitions/`, `images/journal/` e lo strumento `tools/publish.py`. I percorsi relativi interni sono conservati; `js/main.js` importava `js/catalogue.js` e `js/publishing.js`, che restano nel sito, quindi le pagine qui non si aprono più così come sono.

Il repository è pubblico: tutto quello che sta qui è comunque visibile su GitHub. Per toglierlo davvero va spostato fuori dal repository.

# Crediti delle texture delle sale

Tutte le texture delle sale 3D (`sala.html`) sono **prodotte da noi**. Nessuna foto, nessun file scaricato da librerie esterne, nessuna texture di produttori di arredi.

| File (`images/sale/`) | Uso | Come è fatta | Licenza |
|---|---|---|---|
| `intonaco-colore.webp` | muri e soffitti, microvariazione del bianco | rumore periodico filtrato (FFT), seme fisso | nostra, uso libero nel progetto |
| `intonaco-normale.webp` | muri e soffitti, rilievo «buccia d'arancia» | idem, convertito in normal map | nostra |
| `resina-colore.webp`, `resina-colore-512.webp` | pavimento in resina cementizia (1024 px computer, 512 px telefono) | nuvole di spatola, granelli e graffi sottili generati | nostra |
| `resina-ruvidezza.webp` | pavimento, riflessi più o meno lucidi | idem | nostra |
| `resina-normale.webp` | pavimento, leggere imperfezioni | idem | nostra |
| `legno-colore.webp`, `legno-normale.webp` | frassino tinto rovere (Oriental Bench, gambe del Board) | venatura sinusoidale deformata da rumore | nostra |
| `marmo-colore.webp` | piani in marmo Calacatta (Kubit, Radar XL, Bloom, Board) | vene da rumore turbolento | nostra |
| `pelle-normale.webp` | pelle della chaise 317 | grana da rumore | nostra |
| `tessuto-normale.webp` | tessuto di Annika, Boss Pouf, cuscini | trama generata | nostra |

Lo strumento è `tools/texture-sale.py` (Python, numpy + Pillow): rilanciandolo si ottengono gli stessi file.

Generate in sessione, nel ramo `sale-realismo`, l'8 dicembre 2026. Non sono state usate fonti CC0 esterne (ambientCG, Poly Haven): non è servito.

## Altre immagini generate in automatico

- **Luce cotta** (`dist/sale/luce-<chiave>.webp`): la calcola la build con `tools/cuoci-luce.mjs` a partire dall'edificio (`js/sala/luce.js`). Non è un file del repository.
- **Texture disegnate al volo nella scena** (vetrata della hall, diffusori dei lucernari, griglie di ripresa dell'aria, ombre delle stampe, scritte): sono canvas creati dal codice e non pesano nulla da scaricare.

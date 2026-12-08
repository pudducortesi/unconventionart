// Ingresso alle sale 3D. Questo file è piccolo: three.js, le foto e gli Incontri si scaricano
// solo dopo la conferma dei 18 anni e il tocco su «Entra».
import { readSocialEntry } from '../museum/social-entry.js';

const $ = s => document.querySelector(s);
let entryStorage; try { entryStorage = sessionStorage; } catch {}
// L'invito e il ritorno dall'accesso si leggono subito, prima che l'indirizzo cambi.
const entry = readSocialEntry(location, history, entryStorage);
const annuncia = t => { $('#annuncio').textContent = t; };

function webgl() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}

const CHIAVE = 'ua-maggiorenne';
const confermato = () => { try { return sessionStorage.getItem(CHIAVE) === 'si'; } catch { return false; } };

async function entra() {
  $('#soglia').hidden = true;
  if (!webgl()) { $('#senza3d').hidden = false; $('#senza3d a').focus(); return; }
  $('#caricamento').hidden = false;
  try {
    const [{ apriSale }, dati] = await Promise.all([
      import('./scena.js'),
      fetch('data/sale.json').then(r => { if (!r.ok) throw Error('dati'); return r.json(); }),
    ]);
    await apriSale({ dati, entry, annuncia });
    $('#caricamento').hidden = true;
  } catch (e) {
    console.warn(e);
    $('#caricamento').hidden = true; $('#senza3d').hidden = false;
    $('#senza3d p').textContent = 'Le sale non si sono aperte su questo dispositivo. Le opere restano tutte visibili nella galleria.';
  }
}

$('#conferma-eta').addEventListener('submit', e => {
  e.preventDefault();
  if (!$('#eta').checked) { $('#eta').focus(); annuncia('Per entrare conferma di avere almeno 18 anni.'); return; }
  try { sessionStorage.setItem(CHIAVE, 'si'); } catch {}
  entra();
});
if (confermato()) { $('#eta').checked = true; }
$('#soglia').hidden = false;
$('#eta').focus({ preventScroll: true });

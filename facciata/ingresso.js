// Gli inviti agli Incontri e i ritorni dall'accesso arrivano ancora all'indirizzo principale:
// li porto alle sale senza perdere il codice. Nessun'altra funzione: l'ingresso resta statico.
(() => {
  const h = location.hash, q = location.search;
  if (/[#&](visit|access_token|error_description|error)=/.test(h) || /[?&](visit|account)=/.test(q)) location.replace('sala.html' + q + h);
})();

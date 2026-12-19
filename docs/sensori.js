// Funzioni pure sui dati dei sensori.
// "Pure" vuol dire: ricevono valori, restituiscono un risultato, non toccano
// la pagina né i sensori. Per questo si possono testare con node --test.
//
// Il file funziona in due posti:
// - nel browser, caricato con <script>: le funzioni finiscono in window.Sensori
// - in Node, con require(): le funzioni sono in module.exports

(function (radice, fabbrica) {
  const api = fabbrica();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    radice.Sensori = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function eNumero(valore) {
    return typeof valore === "number" && Number.isFinite(valore);
  }

  // Accelerazione totale (in m/s²) dai tre assi: la lunghezza del vettore (x, y, z).
  // Se un asse manca o non è un numero, restituisce NaN.
  function accelerazioneTotale(x, y, z) {
    if (!eNumero(x) || !eNumero(y) || !eNumero(z)) return NaN;
    return Math.hypot(x, y, z);
  }

  // Porta un angolo qualsiasi tra 0 (compreso) e 360 (escluso).
  // Esempi: 370 → 10, -10 → 350, 360 → 0.
  function normalizzaGradi(gradi) {
    if (!eNumero(gradi)) return NaN;
    const risultato = ((gradi % 360) + 360) % 360;
    return risultato === 0 ? 0 : risultato; // evita -0
  }

  // Direzione della bussola in gradi (0 = nord, 90 = est), oppure null se non si sa.
  // - iPhone: webkitCompassHeading è già la direzione verso cui punta il telefono.
  // - Android: alpha di "deviceorientationabsolute" gira in senso antiorario,
  //   quindi la direzione è 360 - alpha. Vale solo se l'orientamento è assoluto
  //   (riferito al nord), altrimenti alpha non dice dov'è il nord.
  function direzioneBussola({ webkitCompassHeading, alpha, assoluto } = {}) {
    if (eNumero(webkitCompassHeading)) {
      return normalizzaGradi(webkitCompassHeading);
    }
    if (assoluto === true && eNumero(alpha)) {
      return normalizzaGradi(360 - alpha);
    }
    return null;
  }

  // Sceglie quali assi usare dall'evento devicemotion.
  // Preferisce "acceleration" (senza gravità: da fermo vale circa 0).
  // Se il telefono non la fornisce, usa "accelerationIncludingGravity"
  // (da fermo vale circa 9,8). Restituisce null se non c'è nessuno dei due.
  function scegliAssi(accelerazione, accelerazioneConGravita) {
    const completi = (a) => a != null && eNumero(a.x) && eNumero(a.y) && eNumero(a.z);
    if (completi(accelerazione)) {
      return { x: accelerazione.x, y: accelerazione.y, z: accelerazione.z, conGravita: false };
    }
    if (completi(accelerazioneConGravita)) {
      const a = accelerazioneConGravita;
      return { x: a.x, y: a.y, z: a.z, conGravita: true };
    }
    return null;
  }

  // Nuovo massimo dopo aver letto un valore. I valori non validi vengono ignorati.
  function aggiornaMassimo(massimo, valore) {
    if (!eNumero(valore)) return massimo;
    if (!eNumero(massimo)) return valore;
    return Math.max(massimo, valore);
  }

  // Vero se il browser vuole che si chieda il permesso con requestPermission()
  // (succede su iPhone e iPad con Safari, per orientamento e movimento).
  function serveRichiestaPermesso(classeEvento) {
    return classeEvento != null && typeof classeEvento.requestPermission === "function";
  }

  // Messaggio in italiano per gli errori del GPS (codici di GeolocationPositionError).
  function messaggioErroreGPS(codice) {
    switch (codice) {
      case 1:
        return "Permesso di posizione negato";
      case 2:
        return "Posizione non disponibile";
      case 3:
        return "Il GPS non ha risposto in tempo";
      default:
        return "Errore del GPS sconosciuto";
    }
  }

  // ---- Formattazione per lo schermo (virgola decimale all'italiana) ----

  const VUOTO = "—";

  function conVirgola(numero, decimali) {
    return numero.toFixed(decimali).replace(".", ",");
  }

  function formattaCoordinata(gradi) {
    return eNumero(gradi) ? conVirgola(gradi, 6) + "°" : VUOTO;
  }

  function formattaPrecisione(metri) {
    return eNumero(metri) ? "± " + Math.round(metri) + " m" : VUOTO;
  }

  // Arrotonda all'intero e normalizza: 359,6 diventa 0°, non 360°.
  function formattaGradi(gradi) {
    return eNumero(gradi) ? normalizzaGradi(Math.round(gradi)) + "°" : VUOTO;
  }

  function formattaAccelerazione(valore) {
    return eNumero(valore) ? conVirgola(valore, 2) + " m/s²" : VUOTO;
  }

  return {
    accelerazioneTotale,
    normalizzaGradi,
    direzioneBussola,
    scegliAssi,
    aggiornaMassimo,
    serveRichiestaPermesso,
    messaggioErroreGPS,
    formattaCoordinata,
    formattaPrecisione,
    formattaGradi,
    formattaAccelerazione,
  };
});

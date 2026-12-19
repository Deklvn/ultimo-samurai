// Armi e swing: solo funzioni pure, come in sensori.js.
// Nel browser le funzioni finiscono in window.Armi, in Node in module.exports.

(function (radice, fabbrica) {
  const api = fabbrica();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    radice.Armi = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // ---------- Dati delle armi ----------
  // raggioMassimo in metri, spicchio in gradi (ampiezza del taglio).
  const ARMI = Object.freeze([
    Object.freeze({ id: "pugnale", nome: "Pugnale", kanji: "短刀", raggioMassimo: 100, spicchio: 20 }),
    Object.freeze({ id: "martello", nome: "Martello", kanji: "槌", raggioMassimo: 500, spicchio: 60 }),
    Object.freeze({ id: "ascia", nome: "Ascia", kanji: "斧", raggioMassimo: 2000, spicchio: 35 }),
    Object.freeze({ id: "katana", nome: "Katana dell'Ultimo Samurai", kanji: "刀", raggioMassimo: 10000, spicchio: 15 }),
  ]);

  // ---------- Valori dello swing (in m/s², accelerazione senza gravità) ----------
  // SOGLIA: sopra questo valore inizia uno swing, quando ci torna sotto finisce.
  // MASSIMO: il picco che vale potenza 100%.
  const SOGLIA = 12;
  const MASSIMO = 40;

  // Gravità terrestre standard, in m/s².
  const G = 9.80665;

  function eNumero(valore) {
    return typeof valore === "number" && Number.isFinite(valore);
  }

  function trovaArma(id) {
    return ARMI.find((arma) => arma.id === id) || null;
  }

  // Se il telefono dà solo l'accelerazione con la gravità (da fermo circa 9,8),
  // toglie la gravità, così la soglia vale uguale su tutti i telefoni.
  function accelerazioneNetta(totale, conGravita) {
    if (!eNumero(totale)) return NaN;
    return conGravita ? Math.abs(totale - G) : totale;
  }

  // ---------- Riconoscimento dello swing ----------
  // Lo stato ricorda se uno swing è in corso, il picco e la direzione al picco.
  function statoSwingIniziale() {
    return { inCorso: false, picco: 0, direzione: null };
  }

  // Riceve lo stato e una nuova lettura; restituisce { stato, swing }.
  // swing è null finché lo swing non finisce; quando finisce vale { picco, direzione }.
  function aggiornaSwing(stato, accelerazione, direzione, soglia = SOGLIA) {
    if (!eNumero(accelerazione)) return { stato, swing: null };
    const direzioneValida = eNumero(direzione) ? direzione : null;

    if (!stato.inCorso) {
      if (accelerazione > soglia) {
        return {
          stato: { inCorso: true, picco: accelerazione, direzione: direzioneValida },
          swing: null,
        };
      }
      return { stato, swing: null };
    }

    if (accelerazione > soglia) {
      if (accelerazione > stato.picco) {
        return {
          stato: {
            inCorso: true,
            picco: accelerazione,
            // se la bussola ora non risponde, tiene l'ultima direzione nota
            direzione: direzioneValida !== null ? direzioneValida : stato.direzione,
          },
          swing: null,
        };
      }
      return { stato, swing: null };
    }

    // Tornato sotto la soglia: swing finito.
    return {
      stato: statoSwingIniziale(),
      swing: { picco: stato.picco, direzione: stato.direzione },
    };
  }

  // ---------- Calcoli del taglio ----------
  // Potenza tra 0 e 1 (1 = 100%): picco rapportato al massimo, limitata al 100%.
  function potenza(picco, massimo = MASSIMO) {
    if (!eNumero(picco) || !eNumero(massimo) || massimo <= 0) return 0;
    return Math.min(1, Math.max(0, picco / massimo));
  }

  // Raggio del taglio in metri: potenza × raggio massimo dell'arma.
  function raggioTaglio(valorePotenza, arma) {
    if (!eNumero(valorePotenza) || arma == null || !eNumero(arma.raggioMassimo)) return 0;
    return valorePotenza * arma.raggioMassimo;
  }

  // Tutto quello che serve mostrare dopo uno swing.
  function risultatoSwing(swing, arma, massimo = MASSIMO) {
    const p = potenza(swing.picco, massimo);
    return {
      arma,
      potenza: p,
      direzione: swing.direzione,
      raggio: raggioTaglio(p, arma),
      spicchio: arma.spicchio,
    };
  }

  // ---------- Formattazione ----------
  const VUOTO = "—";

  function formattaPotenza(valorePotenza) {
    return eNumero(valorePotenza) ? Math.round(valorePotenza * 100) + "%" : VUOTO;
  }

  // Sotto 1 km in metri interi, sopra in km con al massimo due decimali,
  // senza zeri finali inutili e con la virgola: 2000 → "2 km", 7300 → "7,3 km".
  function formattaDistanza(metri) {
    if (!eNumero(metri)) return VUOTO;
    if (Math.round(metri) < 1000) return Math.round(metri) + " m";
    const km = (metri / 1000).toFixed(2).replace(/\.?0+$/, "");
    return km.replace(".", ",") + " km";
  }

  return {
    ARMI,
    SOGLIA,
    MASSIMO,
    G,
    trovaArma,
    accelerazioneNetta,
    statoSwingIniziale,
    aggiornaSwing,
    potenza,
    raggioTaglio,
    risultatoSwing,
    formattaPotenza,
    formattaDistanza,
  };
});

// Strutture tagliate: solo funzioni pure, come in sensori.js e armi.js.
// Qui non si fanno richieste a internet: si prepara la richiesta e si legge
// la risposta. La richiesta vera la fa app.js.
// Nel browser le funzioni finiscono in window.Strutture, in Node in module.exports.

(function (radice, fabbrica) {
  const api = fabbrica();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    radice.Strutture = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // ---------- Valori scelti ----------
  // Raggio medio della Terra in metri.
  const RAGGIO_TERRA = 6371008.8;
  // Server pubblico dell'API Overpass di OpenStreetMap.
  const URL_OVERPASS = "https://overpass-api.de/api/interpreter";
  // Tempo minimo tra la fine di una ricerca e l'inizio della successiva.
  const INTERVALLO_MINIMO_MS = 10000;
  // Secondi che il server può usare al massimo per rispondere.
  const TIMEOUT_SERVER_S = 25;
  // Quante strutture con nome scaricare al massimo (per non chiedere troppi dati).
  const MASSIMO_SCARICATE = 300;
  // Quante strutture mostrare nell'elenco.
  const QUANTE_MOSTRARE = 10;
  // Un punto dell'arco ogni tot gradi: più punti = arco più rotondo.
  const GRADI_PER_PASSO = 5;

  function eNumero(valore) {
    return typeof valore === "number" && Number.isFinite(valore);
  }

  const inRadianti = (gradi) => (gradi * Math.PI) / 180;
  const inGradi = (radianti) => (radianti * 180) / Math.PI;

  // ---------- Geometria sulla sfera ----------
  // Punto che si raggiunge partendo da (lat, lon), andando nella direzione
  // "rotta" (0 = nord, 90 = est) per "metri" metri.
  function puntoDestinazione(lat, lon, rotta, metri) {
    const d = metri / RAGGIO_TERRA; // distanza come angolo al centro della Terra
    const t = inRadianti(rotta);
    const f1 = inRadianti(lat);
    const l1 = inRadianti(lon);
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(t));
    const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    // riporta la longitudine tra -180 e 180
    const lon2 = ((inGradi(l2) + 540) % 360) - 180;
    return { lat: inGradi(f2), lon: lon2 };
  }

  // Distanza in metri tra due punti (formula dell'emisenoverso, "haversine").
  function distanza(lat1, lon1, lat2, lon2) {
    const df = inRadianti(lat2 - lat1);
    const dl = inRadianti(lon2 - lon1);
    const a =
      Math.sin(df / 2) ** 2 + Math.cos(inRadianti(lat1)) * Math.cos(inRadianti(lat2)) * Math.sin(dl / 2) ** 2;
    return 2 * RAGGIO_TERRA * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // ---------- Spicchio del taglio ----------
  // Restituisce i punti del poligono: il centro (la mia posizione) e poi i punti
  // dell'arco, da direzione - ampiezza/2 a direzione + ampiezza/2.
  // Il poligono si chiude da solo tornando al centro.
  // Restituisce null se un dato manca o non ha senso.
  function poligonoTaglio({ lat, lon, direzione, ampiezza, raggio } = {}, gradiPerPasso = GRADI_PER_PASSO) {
    if (![lat, lon, direzione, ampiezza, raggio, gradiPerPasso].every(eNumero)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    if (ampiezza <= 0 || ampiezza >= 360 || raggio <= 0 || gradiPerPasso <= 0) return null;

    const passi = Math.max(2, Math.ceil(ampiezza / gradiPerPasso));
    const inizio = direzione - ampiezza / 2;
    const punti = [{ lat, lon }];
    for (let i = 0; i <= passi; i++) {
      punti.push(puntoDestinazione(lat, lon, inizio + (ampiezza * i) / passi, raggio));
    }
    return punti;
  }

  // Il poligono nel formato che vuole Overpass: "lat lon lat lon ...", 6 decimali (circa 10 cm).
  function testoPoligono(punti) {
    return punti.map((p) => p.lat.toFixed(6) + " " + p.lon.toFixed(6)).join(" ");
  }

  // ---------- Richiesta a Overpass ----------
  // Una sola richiesta che fa due cose:
  // 1. conta gli edifici nello spicchio ("out count": arriva solo il numero, non gli edifici);
  // 2. scarica nome, tipo e punto centrale solo delle strutture con un nome
  //    (al massimo MASSIMO_SCARICATE).
  function costruisciRichiesta(punti, massimo = MASSIMO_SCARICATE) {
    const area = '(poly:"' + testoPoligono(punti) + '")';
    return [
      "[out:json][timeout:" + TIMEOUT_SERVER_S + "];",
      "(",
      '  way["building"]' + area + ";",
      '  relation["building"]' + area + ";",
      ")->.edifici;",
      ".edifici out count;",
      "(",
      '  nwr["name"]["building"]' + area + ";",
      '  nwr["name"]["historic"]' + area + ";",
      '  nwr["name"]["tourism"~"^(attraction|museum|gallery|hotel)$"]' + area + ";",
      '  nwr["name"]["man_made"~"^(tower|lighthouse|bridge|windmill|water_tower|works)$"]' + area + ";",
      '  nwr["name"]["amenity"~"^(place_of_worship|townhall|university|college|school|hospital|theatre|library|courthouse|fire_station|police)$"]' +
        area +
        ";",
      ");",
      "out tags center " + massimo + ";",
    ].join("\n");
  }

  // Il corpo della richiesta POST, come lo vuole Overpass.
  function corpoRichiesta(richiesta) {
    return "data=" + encodeURIComponent(richiesta);
  }

  // ---------- Tipo e importanza delle strutture ----------
  // Si usa la prima regola che corrisponde ai tag della struttura.
  // valore "*" = qualsiasi valore. peso = quanto è importante il tipo.
  const TIPI = Object.freeze([
    ["historic", "castle", "Castello", 80],
    ["building", "cathedral", "Cattedrale", 80],
    ["historic", "monument", "Monumento", 60],
    ["tourism", "museum", "Museo", 60],
    ["tourism", "attraction", "Attrazione", 55],
    ["building", "church", "Chiesa", 50],
    ["building", "mosque", "Moschea", 50],
    ["building", "synagogue", "Sinagoga", 50],
    ["building", "temple", "Tempio", 50],
    ["amenity", "place_of_worship", "Luogo di culto", 50],
    ["historic", "*", "Luogo storico", 50],
    ["amenity", "townhall", "Municipio", 45],
    ["amenity", "university", "Università", 45],
    ["building", "university", "Università", 45],
    ["building", "chapel", "Cappella", 40],
    ["amenity", "theatre", "Teatro", 40],
    ["building", "stadium", "Stadio", 40],
    ["man_made", "lighthouse", "Faro", 40],
    ["man_made", "tower", "Torre", 35],
    ["man_made", "bridge", "Ponte", 35],
    ["man_made", "windmill", "Mulino a vento", 35],
    ["amenity", "hospital", "Ospedale", 35],
    ["building", "hospital", "Ospedale", 35],
    ["amenity", "library", "Biblioteca", 30],
    ["amenity", "courthouse", "Tribunale", 30],
    ["tourism", "gallery", "Galleria d'arte", 30],
    ["building", "train_station", "Stazione", 30],
    ["man_made", "water_tower", "Torre dell'acqua", 25],
    ["amenity", "college", "Scuola", 20],
    ["amenity", "school", "Scuola", 20],
    ["building", "school", "Scuola", 20],
    ["amenity", "fire_station", "Vigili del fuoco", 20],
    ["amenity", "police", "Polizia", 20],
    ["tourism", "hotel", "Hotel", 15],
    ["building", "hotel", "Hotel", 15],
    ["man_made", "works", "Stabilimento", 15],
    ["building", "*", "Edificio", 5],
  ].map(([chiave, valore, nome, peso]) => Object.freeze({ chiave, valore, nome, peso })));

  // Punti in più per chi ha una voce su Wikipedia/Wikidata o è un bene tutelato.
  const BONUS_WIKI = 50;
  const BONUS_TUTELA = 30;

  // Restituisce { nome, peso } del tipo della struttura.
  function tipoStruttura(tag = {}) {
    const regola = TIPI.find((r) => {
      const valore = tag[r.chiave];
      return typeof valore === "string" && valore !== "no" && (r.valore === "*" || r.valore === valore);
    });
    return regola ? { nome: regola.nome, peso: regola.peso } : { nome: "Struttura", peso: 0 };
  }

  // Più alto = più importante.
  function importanza(tag = {}) {
    let punti = tipoStruttura(tag).peso;
    if (tag.wikidata || tag.wikipedia) punti += BONUS_WIKI;
    if (tag.heritage) punti += BONUS_TUTELA;
    return punti;
  }

  // Ordine dell'elenco: prima le più importanti, a parità le più vicine, poi per nome.
  function confrontaStrutture(a, b) {
    return b.importanza - a.importanza || a.distanza - b.distanza || a.nome.localeCompare(b.nome, "it");
  }

  // ---------- Lettura della risposta ----------
  const ERRORE_RISPOSTA = "Il servizio ha mandato una risposta che non riesco a leggere. Riprova più tardi.";
  const ERRORE_TEMPO_SERVER =
    "Il servizio non è riuscito a finire la ricerca in tempo: prova un taglio più corto o riprova più tardi.";

  // Legge il JSON di Overpass. centro = { lat, lon } della mia posizione.
  // Restituisce { ok: true, edifici, conNome, strutture } dove strutture sono
  // le QUANTE_MOSTRARE più importanti, ciascuna { nome, tipo, distanza, importanza };
  // oppure { ok: false, messaggio } se la risposta non va bene.
  function leggiRisposta(json, centro, quante = QUANTE_MOSTRARE) {
    if (json == null || typeof json !== "object" || !Array.isArray(json.elements)) {
      return { ok: false, messaggio: ERRORE_RISPOSTA };
    }
    // Se il server va oltre il tempo risponde lo stesso, ma con un avviso in "remark".
    if (typeof json.remark === "string" && /error/i.test(json.remark)) {
      return { ok: false, messaggio: ERRORE_TEMPO_SERVER };
    }

    const conteggio = json.elements.find((e) => e && e.type === "count");
    const edifici = conteggio && conteggio.tags ? Number(conteggio.tags.total) : NaN;
    if (!Number.isInteger(edifici) || edifici < 0) {
      return { ok: false, messaggio: ERRORE_RISPOSTA };
    }

    // Una struttura per nome: se lo stesso nome compare più volte tiene la più importante
    // (a parità, la più vicina).
    const perNome = new Map();
    for (const elemento of json.elements) {
      if (!elemento || elemento.type === "count" || !elemento.tags) continue;
      const nome = typeof elemento.tags.name === "string" ? elemento.tags.name.trim() : "";
      if (nome === "") continue;
      // I nodi hanno lat/lon, vie e relazioni il punto centrale in "center".
      const punto = eNumero(elemento.lat) ? elemento : elemento.center;
      if (!punto || !eNumero(punto.lat) || !eNumero(punto.lon)) continue;

      const struttura = {
        nome,
        tipo: tipoStruttura(elemento.tags).nome,
        distanza: distanza(centro.lat, centro.lon, punto.lat, punto.lon),
        importanza: importanza(elemento.tags),
      };
      const chiave = nome.toLocaleLowerCase("it");
      const giaVista = perNome.get(chiave);
      if (!giaVista || confrontaStrutture(struttura, giaVista) < 0) {
        perNome.set(chiave, struttura);
      }
    }

    const ordinate = [...perNome.values()].sort(confrontaStrutture);
    return { ok: true, edifici, conNome: ordinate.length, strutture: ordinate.slice(0, quante) };
  }

  // ---------- Limiti di velocità ----------
  // Millisecondi da aspettare prima di poter fare una nuova ricerca.
  // ultimaFine = quando è finita l'ultima ricerca (null se non ce n'è stata nessuna).
  function attesaRicerca(ultimaFine, adesso, intervallo = INTERVALLO_MINIMO_MS) {
    if (!eNumero(ultimaFine)) return 0;
    return Math.max(0, ultimaFine + intervallo - adesso);
  }

  // ---------- Messaggi ----------
  // Perché non si può cercare dopo questo swing (null = si può cercare).
  // posizione = { lat, lon } dal GPS, risultato = quello di Armi.risultatoSwing.
  function motivoNessunaRicerca(posizione, risultato) {
    if (!posizione || !eNumero(posizione.lat) || !eNumero(posizione.lon)) {
      return "Serve la posizione GPS per cercare le strutture tagliate.";
    }
    if (!risultato || !eNumero(risultato.direzione)) {
      return "Serve la direzione della bussola per sapere dove hai tagliato.";
    }
    if (!eNumero(risultato.raggio) || risultato.raggio <= 0) {
      return "Il taglio è troppo debole per raggiungere qualcosa.";
    }
    return null;
  }

  // Messaggio chiaro quando il servizio non risponde.
  // errore = { tipo: "rete" | "tempo" | "http", codice } (codice solo per "http").
  function messaggioErrore({ tipo, codice } = {}) {
    if (tipo === "rete") {
      return "Non riesco a raggiungere il servizio di OpenStreetMap: controlla la connessione.";
    }
    if (tipo === "tempo" || (tipo === "http" && (codice === 504 || codice === 408))) {
      return "Il servizio di OpenStreetMap non ha risposto in tempo. Riprova più tardi.";
    }
    if (tipo === "http" && codice === 429) {
      return "Il servizio di OpenStreetMap è occupato (troppe richieste). Aspetta un po' e riprova.";
    }
    if (tipo === "http" && eNumero(codice)) {
      return "Il servizio di OpenStreetMap ha risposto con un errore (codice " + codice + "). Riprova più tardi.";
    }
    return "Qualcosa è andato storto con il servizio di OpenStreetMap. Riprova più tardi.";
  }

  // ---------- Formattazione ----------
  // Numero intero con il punto delle migliaia: 12345 → "12.345".
  function formattaNumero(n) {
    if (!Number.isInteger(n)) return "—";
    const segno = n < 0 ? "-" : "";
    return segno + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  // "edificio tagliato" o "edifici tagliati".
  function testoEdifici(n) {
    return n === 1 ? "edificio tagliato" : "edifici tagliati";
  }

  return {
    RAGGIO_TERRA,
    URL_OVERPASS,
    INTERVALLO_MINIMO_MS,
    TIMEOUT_SERVER_S,
    MASSIMO_SCARICATE,
    QUANTE_MOSTRARE,
    GRADI_PER_PASSO,
    TIPI,
    puntoDestinazione,
    distanza,
    poligonoTaglio,
    testoPoligono,
    costruisciRichiesta,
    corpoRichiesta,
    tipoStruttura,
    importanza,
    leggiRisposta,
    attesaRicerca,
    motivoNessunaRicerca,
    messaggioErrore,
    formattaNumero,
    testoEdifici,
  };
});

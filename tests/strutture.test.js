// Test delle funzioni pure di docs/strutture.js.
// Si lanciano dalla cartella del progetto con:  node --test
// Nessun test usa internet: la risposta di Overpass è finta (RISPOSTA_FINTA qui sotto).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const St = require(path.join(__dirname, "..", "docs", "strutture.js"));

// Controlla che due numeri siano uguali a meno di "tolleranza".
function vicino(attuale, atteso, tolleranza, messaggio) {
  assert.ok(
    Math.abs(attuale - atteso) <= tolleranza,
    (messaggio || "") + ` atteso ${atteso} ± ${tolleranza}, ottenuto ${attuale}`,
  );
}

// 1 grado sull'equatore, in metri, con il raggio usato da strutture.js.
const METRI_PER_GRADO = (2 * Math.PI * St.RAGGIO_TERRA) / 360;

// Centro di prova: Colosseo (Roma).
const CENTRO = { lat: 41.8902, lon: 12.4922 };

// Risposta finta di Overpass, con la stessa forma di quella vera.
const RISPOSTA_FINTA = {
  version: 0.6,
  generator: "Overpass API (finto per i test)",
  elements: [
    { type: "count", id: 0, tags: { nodes: "0", ways: "1520", relations: "14", areas: "0", total: "1534" } },
    // Via con punto centrale, molto importante (castello con Wikidata).
    {
      type: "way", id: 1, center: { lat: 41.9031, lon: 12.4663 },
      tags: { name: "Castel Sant'Angelo", historic: "castle", building: "yes", wikidata: "Q190098" },
    },
    // Nodo: ha lat/lon direttamente.
    { type: "node", id: 2, lat: 41.8986, lon: 12.4769, tags: { name: "Pantheon", building: "church", wikidata: "Q99309" } },
    // Edificio semplice con nome.
    { type: "way", id: 3, center: { lat: 41.8910, lon: 12.4930 }, tags: { name: "Condominio Aurora", building: "residential" } },
    // Stesso nome di un altro, più lontano: deve restare solo il più vicino.
    { type: "way", id: 4, center: { lat: 41.9500, lon: 12.5500 }, tags: { name: "condominio aurora", building: "residential" } },
    // Senza nome: va ignorato.
    { type: "way", id: 5, center: { lat: 41.8905, lon: 12.4925 }, tags: { building: "yes" } },
    // Nome vuoto: va ignorato.
    { type: "way", id: 6, center: { lat: 41.8905, lon: 12.4925 }, tags: { name: "   ", building: "yes" } },
    // Senza coordinate: va ignorato.
    { type: "relation", id: 7, tags: { name: "Senza centro", building: "yes" } },
    // Scuola.
    { type: "way", id: 8, center: { lat: 41.8950, lon: 12.4950 }, tags: { name: "Scuola Media Manin", amenity: "school", building: "school" } },
  ],
};

// Crea una risposta finta con n edifici con nome, tutti dello stesso tipo.
function rispostaConTanti(n) {
  const elementi = [{ type: "count", id: 0, tags: { total: String(n) } }];
  for (let i = 0; i < n; i++) {
    elementi.push({
      type: "way", id: 100 + i,
      center: { lat: CENTRO.lat + 0.001 * (i + 1), lon: CENTRO.lon },
      tags: { name: "Palazzo " + i, building: "yes" },
    });
  }
  return { elements: elementi };
}

// ---------- Valori scelti ----------
test("valori: 10 secondi tra le ricerche, 10 strutture mostrate, server Overpass pubblico", () => {
  assert.equal(St.INTERVALLO_MINIMO_MS, 10000);
  assert.equal(St.QUANTE_MOSTRARE, 10);
  assert.equal(St.URL_OVERPASS, "https://overpass-api.de/api/interpreter");
  assert.ok(Object.isFrozen(St.TIPI));
});

// ---------- Geometria ----------
test("puntoDestinazione: 1 grado verso est sull'equatore", () => {
  const p = St.puntoDestinazione(0, 0, 90, METRI_PER_GRADO);
  vicino(p.lat, 0, 1e-9);
  vicino(p.lon, 1, 1e-9);
});

test("puntoDestinazione: 1 km verso nord, sud e ovest", () => {
  const nord = St.puntoDestinazione(0, 0, 0, 1000);
  vicino(nord.lat, 1000 / METRI_PER_GRADO, 1e-9);
  vicino(nord.lon, 0, 1e-9);

  const sud = St.puntoDestinazione(10, 20, 180, 1000);
  vicino(sud.lat, 10 - 1000 / METRI_PER_GRADO, 1e-9);
  vicino(sud.lon, 20, 1e-9);

  const ovest = St.puntoDestinazione(0, 0, 270, 1000);
  vicino(ovest.lon, -1000 / METRI_PER_GRADO, 1e-9);
});

test("puntoDestinazione: oltre la linea del cambio di data la longitudine resta tra -180 e 180", () => {
  const p = St.puntoDestinazione(0, 179.9, 90, 0.2 * METRI_PER_GRADO);
  vicino(p.lon, -179.9, 1e-9);
});

test("distanza: valori noti", () => {
  assert.equal(St.distanza(45, 9, 45, 9), 0);
  vicino(St.distanza(0, 0, 0, 1), METRI_PER_GRADO, 1e-6);
  vicino(St.distanza(0, 0, 1, 0), METRI_PER_GRADO, 1e-6);
  // Colosseo → Pantheon: circa 1,6 km
  vicino(St.distanza(41.8902, 12.4922, 41.8986, 12.4769), 1576, 10);
});

test("distanza e puntoDestinazione sono una l'inverso dell'altra", () => {
  for (const rotta of [0, 37, 90, 200, 315]) {
    const p = St.puntoDestinazione(CENTRO.lat, CENTRO.lon, rotta, 2500);
    vicino(St.distanza(CENTRO.lat, CENTRO.lon, p.lat, p.lon), 2500, 1e-6, `rotta ${rotta}:`);
  }
});

// ---------- Spicchio ----------
test("poligonoTaglio: centro più punti dell'arco, tutti alla distanza del raggio", () => {
  const punti = St.poligonoTaglio({ ...CENTRO, direzione: 90, ampiezza: 35, raggio: 1500 });
  // 35° / 5° = 7 passi → 8 punti sull'arco, più il centro
  assert.equal(punti.length, 9);
  assert.deepEqual(punti[0], CENTRO);
  for (const p of punti.slice(1)) {
    vicino(St.distanza(CENTRO.lat, CENTRO.lon, p.lat, p.lon), 1500, 1e-6);
  }
});

test("poligonoTaglio: lo spicchio è centrato sulla direzione della bussola", () => {
  // Verso nord, largo 90°, dall'equatore: i bordi sono a -45° e +45°.
  const punti = St.poligonoTaglio({ lat: 0, lon: 0, direzione: 0, ampiezza: 90, raggio: 1000 });
  const arco = punti.slice(1);
  const primo = arco[0];
  const mezzo = arco[(arco.length - 1) / 2];
  const ultimo = arco[arco.length - 1];
  const lato = (1000 * Math.SQRT1_2) / METRI_PER_GRADO; // spostamento a 45°

  vicino(primo.lat, lato, 1e-6);
  vicino(primo.lon, -lato, 1e-6); // bordo sinistro, verso nord-ovest
  vicino(mezzo.lat, 1000 / METRI_PER_GRADO, 1e-9);
  vicino(mezzo.lon, 0, 1e-12); // centro dell'arco, dritto a nord
  vicino(ultimo.lat, lato, 1e-6);
  vicino(ultimo.lon, lato, 1e-6); // bordo destro, verso nord-est
});

test("poligonoTaglio: anche uno spicchio stretto ha almeno 3 punti sull'arco", () => {
  const punti = St.poligonoTaglio({ ...CENTRO, direzione: 0, ampiezza: 2, raggio: 100 });
  assert.equal(punti.length, 4);
});

test("poligonoTaglio: un punto ogni 5 gradi per le armi del gioco", () => {
  const conta = (ampiezza) => St.poligonoTaglio({ ...CENTRO, direzione: 0, ampiezza, raggio: 100 }).length;
  assert.equal(conta(15), 5); // katana
  assert.equal(conta(20), 6); // pugnale
  assert.equal(conta(35), 9); // ascia
  assert.equal(conta(60), 14); // martello
});

test("poligonoTaglio: null se mancano dati o non hanno senso", () => {
  const buono = { ...CENTRO, direzione: 0, ampiezza: 20, raggio: 100 };
  assert.equal(St.poligonoTaglio({ ...buono, direzione: null }), null);
  assert.equal(St.poligonoTaglio({ ...buono, lat: undefined }), null);
  assert.equal(St.poligonoTaglio({ ...buono, lat: 91 }), null);
  assert.equal(St.poligonoTaglio({ ...buono, lon: -181 }), null);
  assert.equal(St.poligonoTaglio({ ...buono, raggio: 0 }), null);
  assert.equal(St.poligonoTaglio({ ...buono, ampiezza: 0 }), null);
  assert.equal(St.poligonoTaglio({ ...buono, ampiezza: 360 }), null);
  assert.equal(St.poligonoTaglio({ ...buono, raggio: NaN }), null);
  assert.equal(St.poligonoTaglio(), null);
});

test("testoPoligono: 'lat lon' con 6 decimali, separati da spazi", () => {
  assert.equal(
    St.testoPoligono([{ lat: 41.8902, lon: 12.4922 }, { lat: -0.1234567, lon: 1 }]),
    "41.890200 12.492200 -0.123457 1.000000",
  );
});

// ---------- Richiesta ----------
test("costruisciRichiesta: una sola richiesta che conta gli edifici e scarica solo quelli con nome", () => {
  const punti = [{ lat: 1, lon: 2 }, { lat: 1.5, lon: 2 }, { lat: 1.5, lon: 2.5 }];
  const area = '(poly:"1.000000 2.000000 1.500000 2.000000 1.500000 2.500000")';
  const richiesta = St.costruisciRichiesta(punti);

  assert.equal(
    richiesta,
    [
      "[out:json][timeout:25];",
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
      "out tags center 300;",
    ].join("\n"),
  );
});

test("costruisciRichiesta: gli edifici si contano soltanto, i dettagli sono solo per chi ha un nome", () => {
  const richiesta = St.costruisciRichiesta([{ lat: 0, lon: 0 }, { lat: 1, lon: 0 }, { lat: 1, lon: 1 }]);
  // un solo "out" per gli edifici, ed è un conteggio
  assert.equal((richiesta.match(/^\.edifici out count;$/gm) || []).length, 1);
  // ogni riga che scarica dettagli chiede il tag name
  const righeDettaglio = richiesta.split("\n").filter((r) => r.startsWith("  nwr"));
  assert.equal(righeDettaglio.length, 5);
  assert.ok(righeDettaglio.every((r) => r.startsWith('  nwr["name"]')));
  // esattamente due "out": il conteggio e i dettagli limitati
  // (le istruzioni "out" sono le righe che iniziano con "out" o ".edifici out")
  assert.equal(richiesta.split("\n").filter((r) => /^(\.\w+ )?out /.test(r)).length, 2);
});

test("costruisciRichiesta: si può cambiare il massimo di strutture scaricate", () => {
  const richiesta = St.costruisciRichiesta([{ lat: 0, lon: 0 }, { lat: 1, lon: 0 }, { lat: 1, lon: 1 }], 50);
  assert.ok(richiesta.endsWith("out tags center 50;"));
});

test("corpoRichiesta: 'data=' più la richiesta codificata", () => {
  assert.equal(St.corpoRichiesta('a b"[x];'), "data=a%20b%22%5Bx%5D%3B");
});

// ---------- Tipo e importanza ----------
test("tipoStruttura: nome italiano del tipo, dalla prima regola che corrisponde", () => {
  assert.deepEqual(St.tipoStruttura({ historic: "castle", building: "yes" }), { nome: "Castello", peso: 80 });
  assert.deepEqual(St.tipoStruttura({ building: "church", amenity: "place_of_worship" }), { nome: "Chiesa", peso: 50 });
  assert.deepEqual(St.tipoStruttura({ amenity: "place_of_worship" }), { nome: "Luogo di culto", peso: 50 });
  assert.deepEqual(St.tipoStruttura({ historic: "wayside_shrine" }), { nome: "Luogo storico", peso: 50 });
  assert.deepEqual(St.tipoStruttura({ man_made: "tower" }), { nome: "Torre", peso: 35 });
  assert.deepEqual(St.tipoStruttura({ amenity: "school", building: "yes" }), { nome: "Scuola", peso: 20 });
  assert.deepEqual(St.tipoStruttura({ building: "residential" }), { nome: "Edificio", peso: 5 });
  assert.deepEqual(St.tipoStruttura({ shop: "bakery" }), { nome: "Struttura", peso: 0 });
  assert.deepEqual(St.tipoStruttura(), { nome: "Struttura", peso: 0 });
});

test("tipoStruttura: building=no non conta come edificio", () => {
  assert.deepEqual(St.tipoStruttura({ building: "no" }), { nome: "Struttura", peso: 0 });
});

test("importanza: peso del tipo più i bonus per Wikipedia/Wikidata e tutela", () => {
  assert.equal(St.importanza({ building: "yes" }), 5);
  assert.equal(St.importanza({ building: "yes", wikidata: "Q1" }), 55);
  assert.equal(St.importanza({ building: "yes", wikipedia: "it:Qualcosa" }), 55);
  assert.equal(St.importanza({ historic: "castle", wikidata: "Q1", heritage: "2" }), 160);
  assert.equal(St.importanza({}), 0);
});

// ---------- Lettura della risposta ----------
test("leggiRisposta: numero totale di edifici dal conteggio", () => {
  const esito = St.leggiRisposta(RISPOSTA_FINTA, CENTRO);
  assert.equal(esito.ok, true);
  assert.equal(esito.edifici, 1534);
});

test("leggiRisposta: strutture con nome in ordine di importanza, con tipo e distanza", () => {
  const esito = St.leggiRisposta(RISPOSTA_FINTA, CENTRO);
  assert.deepEqual(
    esito.strutture.map((s) => [s.nome, s.tipo, s.importanza]),
    [
      ["Castel Sant'Angelo", "Castello", 130],
      ["Pantheon", "Chiesa", 100],
      ["Scuola Media Manin", "Scuola", 20],
      ["Condominio Aurora", "Edificio", 5],
    ],
  );
  vicino(esito.strutture[0].distanza, St.distanza(CENTRO.lat, CENTRO.lon, 41.9031, 12.4663), 1e-9);
  vicino(esito.strutture[1].distanza, 1576, 10); // il nodo usa lat/lon diretti
});

test("leggiRisposta: ignora elementi senza nome, con nome vuoto o senza coordinate", () => {
  const nomi = St.leggiRisposta(RISPOSTA_FINTA, CENTRO).strutture.map((s) => s.nome);
  assert.ok(!nomi.includes("Senza centro"));
  assert.ok(!nomi.includes(""));
  assert.equal(St.leggiRisposta(RISPOSTA_FINTA, CENTRO).conNome, 4);
});

test("leggiRisposta: lo stesso nome compare una volta sola, la più vicina", () => {
  const esito = St.leggiRisposta(RISPOSTA_FINTA, CENTRO);
  const aurora = esito.strutture.filter((s) => s.nome.toLowerCase() === "condominio aurora");
  assert.equal(aurora.length, 1);
  assert.equal(aurora[0].nome, "Condominio Aurora");
  assert.ok(aurora[0].distanza < 200);
});

test("leggiRisposta: al massimo 10 strutture, a parità di importanza le più vicine", () => {
  const esito = St.leggiRisposta(rispostaConTanti(25), CENTRO);
  assert.equal(esito.edifici, 25);
  assert.equal(esito.conNome, 25);
  assert.deepEqual(
    esito.strutture.map((s) => s.nome),
    ["Palazzo 0", "Palazzo 1", "Palazzo 2", "Palazzo 3", "Palazzo 4",
      "Palazzo 5", "Palazzo 6", "Palazzo 7", "Palazzo 8", "Palazzo 9"],
  );
});

test("leggiRisposta: nessun edificio e nessuna struttura", () => {
  const esito = St.leggiRisposta({ elements: [{ type: "count", id: 0, tags: { total: "0" } }] }, CENTRO);
  assert.deepEqual(esito, { ok: true, edifici: 0, conNome: 0, strutture: [] });
});

test("leggiRisposta: risposta non valida = messaggio d'errore", () => {
  for (const sbagliata of [null, undefined, "testo", {}, { elements: "no" }, { elements: [] },
    { elements: [{ type: "count", tags: { total: "tanti" } }] }]) {
    const esito = St.leggiRisposta(sbagliata, CENTRO);
    assert.equal(esito.ok, false);
    assert.match(esito.messaggio, /non riesco a leggere/);
  }
});

test("leggiRisposta: se il server è andato oltre il tempo lo dice", () => {
  const esito = St.leggiRisposta(
    { remark: "runtime error: Query timed out in \"query\" at line 3 after 26 seconds.", elements: [] },
    CENTRO,
  );
  assert.equal(esito.ok, false);
  assert.match(esito.messaggio, /in tempo/);
});

test("leggiRisposta: non modifica la risposta che riceve", () => {
  const copia = JSON.parse(JSON.stringify(RISPOSTA_FINTA));
  St.leggiRisposta(RISPOSTA_FINTA, CENTRO);
  assert.deepEqual(RISPOSTA_FINTA, copia);
});

// ---------- Limiti di velocità ----------
test("attesaRicerca: almeno 10 secondi dalla fine dell'ultima ricerca", () => {
  assert.equal(St.attesaRicerca(null, 5000), 0); // prima ricerca: subito
  assert.equal(St.attesaRicerca(1000, 1000), 10000);
  assert.equal(St.attesaRicerca(1000, 4000), 7000);
  assert.equal(St.attesaRicerca(1000, 11000), 0);
  assert.equal(St.attesaRicerca(1000, 60000), 0);
  assert.equal(St.attesaRicerca(1000, 2000, 3000), 2000);
});

// ---------- Messaggi ----------
test("motivoNessunaRicerca: serve GPS, bussola e un raggio", () => {
  const taglio = { direzione: 90, raggio: 500 };
  assert.equal(St.motivoNessunaRicerca(CENTRO, taglio), null);
  assert.match(St.motivoNessunaRicerca(null, taglio), /GPS/);
  assert.match(St.motivoNessunaRicerca({ lat: 1, lon: null }, taglio), /GPS/);
  assert.match(St.motivoNessunaRicerca(CENTRO, { direzione: null, raggio: 500 }), /bussola/);
  assert.match(St.motivoNessunaRicerca(CENTRO, { direzione: 90, raggio: 0 }), /debole/);
});

test("messaggioErrore: un messaggio chiaro per ogni problema", () => {
  assert.match(St.messaggioErrore({ tipo: "rete" }), /connessione/);
  assert.match(St.messaggioErrore({ tipo: "tempo" }), /non ha risposto in tempo/);
  assert.match(St.messaggioErrore({ tipo: "http", codice: 504 }), /non ha risposto in tempo/);
  assert.match(St.messaggioErrore({ tipo: "http", codice: 429 }), /troppe richieste/);
  assert.equal(
    St.messaggioErrore({ tipo: "http", codice: 500 }),
    "Il servizio di OpenStreetMap ha risposto con un errore (codice 500). Riprova più tardi.",
  );
  assert.match(St.messaggioErrore(), /storto/);
});

// ---------- Formattazione ----------
test("formattaNumero: punto delle migliaia", () => {
  assert.equal(St.formattaNumero(0), "0");
  assert.equal(St.formattaNumero(999), "999");
  assert.equal(St.formattaNumero(1000), "1.000");
  assert.equal(St.formattaNumero(1534), "1.534");
  assert.equal(St.formattaNumero(1234567), "1.234.567");
  assert.equal(St.formattaNumero(-2500), "-2.500");
  assert.equal(St.formattaNumero(1.5), "—");
  assert.equal(St.formattaNumero(null), "—");
});

test("testoEdifici: singolare e plurale", () => {
  assert.equal(St.testoEdifici(1), "edificio tagliato");
  assert.equal(St.testoEdifici(0), "edifici tagliati");
  assert.equal(St.testoEdifici(2), "edifici tagliati");
});

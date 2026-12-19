// Test delle funzioni pure di docs/sensori.js.
// Si lanciano dalla cartella del progetto con:  node --test

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const S = require(path.join(__dirname, "..", "docs", "sensori.js"));

test("accelerazioneTotale: lunghezza del vettore dai tre assi", () => {
  assert.equal(S.accelerazioneTotale(3, 4, 0), 5);
  assert.equal(S.accelerazioneTotale(1, 2, 2), 3);
  assert.equal(S.accelerazioneTotale(-3, -4, 0), 5);
  assert.equal(S.accelerazioneTotale(0, 0, 0), 0);
  assert.equal(S.accelerazioneTotale(0, 0, 9.81), 9.81);
});

test("accelerazioneTotale: NaN se manca un asse", () => {
  assert.ok(Number.isNaN(S.accelerazioneTotale(1, null, 2)));
  assert.ok(Number.isNaN(S.accelerazioneTotale(1, 2)));
  assert.ok(Number.isNaN(S.accelerazioneTotale(1, 2, NaN)));
  assert.ok(Number.isNaN(S.accelerazioneTotale("3", 4, 0)));
});

test("normalizzaGradi: porta l'angolo tra 0 e 360", () => {
  assert.equal(S.normalizzaGradi(0), 0);
  assert.equal(S.normalizzaGradi(90), 90);
  assert.equal(S.normalizzaGradi(359.5), 359.5);
  assert.equal(S.normalizzaGradi(360), 0);
  assert.equal(S.normalizzaGradi(370), 10);
  assert.equal(S.normalizzaGradi(720), 0);
  assert.equal(S.normalizzaGradi(-10), 350);
  assert.equal(S.normalizzaGradi(-370), 350);
});

test("normalizzaGradi: niente -0 e NaN per valori non validi", () => {
  assert.ok(Object.is(S.normalizzaGradi(-360), 0));
  assert.ok(Object.is(S.normalizzaGradi(-0), 0));
  assert.ok(Number.isNaN(S.normalizzaGradi(NaN)));
  assert.ok(Number.isNaN(S.normalizzaGradi(Infinity)));
  assert.ok(Number.isNaN(S.normalizzaGradi(null)));
});

test("direzioneBussola: iPhone usa webkitCompassHeading", () => {
  assert.equal(S.direzioneBussola({ webkitCompassHeading: 90 }), 90);
  assert.equal(S.direzioneBussola({ webkitCompassHeading: 370 }), 10);
  // webkitCompassHeading ha la precedenza su alpha
  assert.equal(S.direzioneBussola({ webkitCompassHeading: 45, alpha: 10, assoluto: true }), 45);
});

test("direzioneBussola: Android usa 360 - alpha se assoluto", () => {
  assert.equal(S.direzioneBussola({ alpha: 90, assoluto: true }), 270);
  assert.equal(S.direzioneBussola({ alpha: 270, assoluto: true }), 90);
  assert.equal(S.direzioneBussola({ alpha: 0, assoluto: true }), 0);
  assert.equal(S.direzioneBussola({ alpha: 360, assoluto: true }), 0);
});

test("direzioneBussola: null se non si sa dov'è il nord", () => {
  assert.equal(S.direzioneBussola({ alpha: 90, assoluto: false }), null);
  assert.equal(S.direzioneBussola({ alpha: 90 }), null);
  assert.equal(S.direzioneBussola({ alpha: null, assoluto: true }), null);
  assert.equal(S.direzioneBussola({ webkitCompassHeading: null }), null);
  assert.equal(S.direzioneBussola({}), null);
  assert.equal(S.direzioneBussola(), null);
});

test("scegliAssi: preferisce l'accelerazione senza gravità", () => {
  assert.deepEqual(
    S.scegliAssi({ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 }),
    { x: 1, y: 2, z: 3, conGravita: false },
  );
});

test("scegliAssi: usa quella con gravità se l'altra manca o è incompleta", () => {
  const conGravita = { x: 0, y: 0, z: 9.81 };
  const atteso = { x: 0, y: 0, z: 9.81, conGravita: true };
  assert.deepEqual(S.scegliAssi(null, conGravita), atteso);
  assert.deepEqual(S.scegliAssi({ x: null, y: null, z: null }, conGravita), atteso);
  assert.deepEqual(S.scegliAssi({ x: 1, y: 2 }, conGravita), atteso);
});

test("scegliAssi: null se non c'è nessun dato", () => {
  assert.equal(S.scegliAssi(null, null), null);
  assert.equal(S.scegliAssi(undefined, { x: 1, y: null, z: 3 }), null);
});

test("aggiornaMassimo: tiene il valore più grande", () => {
  assert.equal(S.aggiornaMassimo(0, 5), 5);
  assert.equal(S.aggiornaMassimo(5, 3), 5);
  assert.equal(S.aggiornaMassimo(5, 5), 5);
  assert.equal(S.aggiornaMassimo(2.5, 7.25), 7.25);
});

test("aggiornaMassimo: ignora i valori non validi", () => {
  assert.equal(S.aggiornaMassimo(5, NaN), 5);
  assert.equal(S.aggiornaMassimo(5, null), 5);
  assert.equal(S.aggiornaMassimo(null, 4), 4);
  assert.equal(S.aggiornaMassimo(null, NaN), null);
});

test("serveRichiestaPermesso: vero solo se c'è requestPermission", () => {
  assert.equal(S.serveRichiestaPermesso({ requestPermission: () => Promise.resolve("granted") }), true);
  assert.equal(S.serveRichiestaPermesso({}), false);
  assert.equal(S.serveRichiestaPermesso({ requestPermission: "no" }), false);
  assert.equal(S.serveRichiestaPermesso(undefined), false);
  assert.equal(S.serveRichiestaPermesso(null), false);
});

test("messaggioErroreGPS: un messaggio per ogni codice", () => {
  assert.equal(S.messaggioErroreGPS(1), "Permesso di posizione negato");
  assert.equal(S.messaggioErroreGPS(2), "Posizione non disponibile");
  assert.equal(S.messaggioErroreGPS(3), "Il GPS non ha risposto in tempo");
  assert.equal(S.messaggioErroreGPS(99), "Errore del GPS sconosciuto");
});

test("formattazione: numeri con la virgola e unità di misura", () => {
  assert.equal(S.formattaCoordinata(45.4642036), "45,464204°");
  assert.equal(S.formattaCoordinata(-9.1), "-9,100000°");
  assert.equal(S.formattaPrecisione(12.4), "± 12 m");
  assert.equal(S.formattaPrecisione(12.5), "± 13 m");
  assert.equal(S.formattaGradi(275.4), "275°");
  assert.equal(S.formattaGradi(359.6), "0°");
  assert.equal(S.formattaAccelerazione(9.80665), "9,81 m/s²");
  assert.equal(S.formattaAccelerazione(0), "0,00 m/s²");
});

test("formattazione: trattino lungo quando il dato manca", () => {
  assert.equal(S.formattaCoordinata(null), "—");
  assert.equal(S.formattaPrecisione(undefined), "—");
  assert.equal(S.formattaGradi(NaN), "—");
  assert.equal(S.formattaAccelerazione(null), "—");
});

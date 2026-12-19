// Test delle funzioni pure di docs/armi.js.
// Si lanciano dalla cartella del progetto con:  node --test

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const A = require(path.join(__dirname, "..", "docs", "armi.js"));

// Passa una serie di letture a aggiornaSwing e raccoglie gli swing finiti.
// Ogni lettura è [accelerazione, direzione].
function simula(letture, soglia) {
  let stato = A.statoSwingIniziale();
  const swing = [];
  for (const [accelerazione, direzione] of letture) {
    const esito = A.aggiornaSwing(stato, accelerazione, direzione, soglia);
    stato = esito.stato;
    if (esito.swing) swing.push(esito.swing);
  }
  return { stato, swing };
}

test("ARMI: quattro armi con i valori richiesti", () => {
  assert.deepEqual(
    A.ARMI.map((a) => [a.id, a.nome, a.kanji, a.raggioMassimo, a.spicchio]),
    [
      ["pugnale", "Pugnale", "短刀", 100, 20],
      ["martello", "Martello", "槌", 500, 60],
      ["ascia", "Ascia", "斧", 2000, 35],
      ["katana", "Katana dell'Ultimo Samurai", "刀", 10000, 15],
    ],
  );
});

test("ARMI: i dati non si possono cambiare per sbaglio", () => {
  assert.ok(Object.isFrozen(A.ARMI));
  assert.ok(A.ARMI.every((arma) => Object.isFrozen(arma)));
});

test("SOGLIA e MASSIMO: valori scelti", () => {
  assert.equal(A.SOGLIA, 12);
  assert.equal(A.MASSIMO, 40);
});

test("trovaArma: per id, null se non esiste", () => {
  assert.equal(A.trovaArma("ascia").nome, "Ascia");
  assert.equal(A.trovaArma("katana").raggioMassimo, 10000);
  assert.equal(A.trovaArma("lancia"), null);
  assert.equal(A.trovaArma(undefined), null);
});

test("accelerazioneNetta: toglie la gravità solo se c'è", () => {
  assert.equal(A.accelerazioneNetta(15, false), 15);
  assert.equal(A.accelerazioneNetta(A.G, true), 0);
  assert.ok(Math.abs(A.accelerazioneNetta(A.G + 20, true) - 20) < 1e-9);
  assert.ok(Math.abs(A.accelerazioneNetta(A.G - 3, true) - 3) < 1e-9);
  assert.ok(Number.isNaN(A.accelerazioneNetta(NaN, true)));
  assert.ok(Number.isNaN(A.accelerazioneNetta(null, false)));
});

test("aggiornaSwing: sotto la soglia non succede niente", () => {
  const { stato, swing } = simula([[0.5, 10], [5, 10], [11.9, 10], [12, 10]]);
  assert.deepEqual(swing, []);
  assert.deepEqual(stato, A.statoSwingIniziale());
});

test("aggiornaSwing: sopra la soglia e poi sotto = uno swing con il suo picco", () => {
  const { stato, swing } = simula([[2, 90], [15, 90], [31, 95], [22, 100], [4, 100]]);
  assert.deepEqual(swing, [{ picco: 31, direzione: 95 }]);
  assert.equal(stato.inCorso, false);
});

test("aggiornaSwing: la direzione è quella del momento del picco", () => {
  const { swing } = simula([[20, 10], [35, 200], [25, 300], [1, 300]]);
  assert.deepEqual(swing, [{ picco: 35, direzione: 200 }]);
});

test("aggiornaSwing: se al picco la bussola manca, tiene l'ultima direzione nota", () => {
  const { swing } = simula([[20, 45], [30, null], [1, null]]);
  assert.deepEqual(swing, [{ picco: 30, direzione: 45 }]);
});

test("aggiornaSwing: senza bussola la direzione resta null", () => {
  const { swing } = simula([[20, null], [1, null]]);
  assert.deepEqual(swing, [{ picco: 20, direzione: null }]);
});

test("aggiornaSwing: finché resta sopra la soglia lo swing non finisce", () => {
  const { stato, swing } = simula([[20, 0], [25, 0], [18, 0]]);
  assert.deepEqual(swing, []);
  assert.deepEqual(stato, { inCorso: true, picco: 25, direzione: 0 });
});

test("aggiornaSwing: due swing di fila sono contati separatamente", () => {
  const { swing } = simula([[20, 0], [3, 0], [1, 0], [40, 180], [50, 190], [2, 190]]);
  assert.deepEqual(swing, [
    { picco: 20, direzione: 0 },
    { picco: 50, direzione: 190 },
  ]);
});

test("aggiornaSwing: le letture non valide vengono ignorate", () => {
  const { swing } = simula([[20, 0], [NaN, 0], [null, 0], [1, 0]]);
  assert.deepEqual(swing, [{ picco: 20, direzione: 0 }]);
});

test("aggiornaSwing: si può usare un'altra soglia", () => {
  const { swing } = simula([[8, 0], [3, 0]], 5);
  assert.deepEqual(swing, [{ picco: 8, direzione: 0 }]);
});

test("aggiornaSwing: non modifica lo stato che riceve", () => {
  const iniziale = A.statoSwingIniziale();
  A.aggiornaSwing(iniziale, 30, 90);
  assert.deepEqual(iniziale, { inCorso: false, picco: 0, direzione: null });
});

test("potenza: picco diviso massimo, limitata al 100%", () => {
  assert.equal(A.potenza(20), 0.5);
  assert.equal(A.potenza(40), 1);
  assert.equal(A.potenza(80), 1);
  assert.equal(A.potenza(12), 0.3);
  assert.equal(A.potenza(10, 20), 0.5);
  assert.equal(A.potenza(-5), 0);
  assert.equal(A.potenza(NaN), 0);
  assert.equal(A.potenza(10, 0), 0);
});

test("raggioTaglio: potenza per raggio massimo dell'arma", () => {
  assert.equal(A.raggioTaglio(1, A.trovaArma("pugnale")), 100);
  assert.equal(A.raggioTaglio(0.25, A.trovaArma("martello")), 125);
  assert.equal(A.raggioTaglio(0.75, A.trovaArma("ascia")), 1500);
  assert.equal(A.raggioTaglio(0.5, A.trovaArma("katana")), 5000);
  assert.equal(A.raggioTaglio(0, A.trovaArma("katana")), 0);
  assert.equal(A.raggioTaglio(0.5, null), 0);
});

test("risultatoSwing: tutto quello da mostrare dopo il taglio", () => {
  const ascia = A.trovaArma("ascia");
  assert.deepEqual(A.risultatoSwing({ picco: 30, direzione: 90 }, ascia), {
    arma: ascia,
    potenza: 0.75,
    direzione: 90,
    raggio: 1500,
    spicchio: 35,
  });
});

test("risultatoSwing: un colpo fortissimo con la katana arriva a 10 km", () => {
  const katana = A.trovaArma("katana");
  const r = A.risultatoSwing({ picco: 70, direzione: null }, katana);
  assert.equal(r.potenza, 1);
  assert.equal(r.raggio, 10000);
  assert.equal(r.spicchio, 15);
  assert.equal(r.direzione, null);
});

test("formattaPotenza: percentuale intera", () => {
  assert.equal(A.formattaPotenza(0.734), "73%");
  assert.equal(A.formattaPotenza(0.3), "30%");
  assert.equal(A.formattaPotenza(1), "100%");
  assert.equal(A.formattaPotenza(0), "0%");
  assert.equal(A.formattaPotenza(NaN), "—");
});

test("formattaDistanza: metri sotto 1 km, poi km con la virgola", () => {
  assert.equal(A.formattaDistanza(0), "0 m");
  assert.equal(A.formattaDistanza(350), "350 m");
  assert.equal(A.formattaDistanza(999.4), "999 m");
  assert.equal(A.formattaDistanza(999.6), "1 km");
  assert.equal(A.formattaDistanza(1500), "1,5 km");
  assert.equal(A.formattaDistanza(1234), "1,23 km");
  assert.equal(A.formattaDistanza(2000), "2 km");
  assert.equal(A.formattaDistanza(7300), "7,3 km");
  assert.equal(A.formattaDistanza(10000), "10 km");
  assert.equal(A.formattaDistanza(10050), "10,05 km");
  assert.equal(A.formattaDistanza(null), "—");
});

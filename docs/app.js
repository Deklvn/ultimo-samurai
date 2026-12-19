// Interfaccia: collega la pagina ai sensori del telefono.
// Tutti i calcoli stanno in sensori.js (window.Sensori), qui c'è solo
// la parte che chiede i permessi, ascolta gli eventi e aggiorna lo schermo.

(function () {
  "use strict";

  const S = window.Sensori;
  const A = window.Armi;
  const $ = (id) => document.getElementById(id);

  const elementi = {
    attiva: $("attiva"),
    azzera: $("azzera"),
    inizio: $("inizio"),
    dati: $("dati"),
    messaggioInizio: $("messaggio-inizio"),
    latitudine: $("latitudine"),
    longitudine: $("longitudine"),
    precisione: $("precisione"),
    statoGps: $("stato-gps"),
    direzione: $("direzione"),
    statoBussola: $("stato-bussola"),
    accelerazione: $("accelerazione"),
    massima: $("massima"),
    statoMovimento: $("stato-movimento"),
    carteArmi: $("carte-armi"),
    pannelloTaglio: $("pannello-taglio"),
    invitoTaglio: $("invito-taglio"),
    valoriTaglio: $("valori-taglio"),
    taglioArma: $("taglio-arma"),
    taglioPotenza: $("taglio-potenza"),
    taglioDirezione: $("taglio-direzione"),
    taglioRaggio: $("taglio-raggio"),
    taglioSpicchio: $("taglio-spicchio"),
  };

  // Ultimi valori letti dai sensori.
  const stato = {
    direzione: null,
    accelerazione: null,
    massima: null,
    conGravita: false,
    disegnoPrenotato: false,
    armaScelta: A.ARMI[0],
    swing: A.statoSwingIniziale(),
  };

  // Dopo questo tempo senza dati, avvisa che il sensore forse non c'è.
  const ATTESA_SENSORE_MS = 4000;

  function scriviStato(elemento, testo, errore) {
    elemento.textContent = testo;
    elemento.classList.toggle("errore", Boolean(errore));
  }

  // I sensori mandano decine di eventi al secondo: si ridisegna al massimo
  // una volta per fotogramma.
  function prenotaDisegno() {
    if (stato.disegnoPrenotato) return;
    stato.disegnoPrenotato = true;
    requestAnimationFrame(() => {
      stato.disegnoPrenotato = false;
      elementi.direzione.textContent = S.formattaGradi(stato.direzione);
      elementi.accelerazione.textContent = S.formattaAccelerazione(stato.accelerazione);
      elementi.massima.textContent = S.formattaAccelerazione(stato.massima);
    });
  }

  // ---------- GPS ----------
  function avviaGps() {
    if (!("geolocation" in navigator)) {
      scriviStato(elementi.statoGps, "Questo browser non ha il GPS", true);
      return;
    }
    navigator.geolocation.watchPosition(
      (posizione) => {
        const c = posizione.coords;
        elementi.latitudine.textContent = S.formattaCoordinata(c.latitude);
        elementi.longitudine.textContent = S.formattaCoordinata(c.longitude);
        elementi.precisione.textContent = S.formattaPrecisione(c.accuracy);
        scriviStato(elementi.statoGps, "GPS attivo", false);
      },
      (errore) => {
        scriviStato(elementi.statoGps, S.messaggioErroreGPS(errore.code), true);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }

  // ---------- Bussola ----------
  function avviaBussola() {
    // Android con Chrome: l'evento "deviceorientationabsolute" è riferito al nord.
    // iPhone con Safari: "deviceorientation" porta webkitCompassHeading.
    const nomeEvento =
      "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    let ricevuto = false;

    window.addEventListener(nomeEvento, (evento) => {
      const direzione = S.direzioneBussola({
        webkitCompassHeading: evento.webkitCompassHeading,
        alpha: evento.alpha,
        assoluto: evento.absolute === true || evento.type === "deviceorientationabsolute",
      });
      if (direzione === null) return;
      if (!ricevuto) {
        ricevuto = true;
        scriviStato(elementi.statoBussola, "Bussola attiva", false);
      }
      stato.direzione = direzione;
      prenotaDisegno();
    });

    setTimeout(() => {
      if (!ricevuto) {
        scriviStato(elementi.statoBussola, "Nessun dato: il dispositivo potrebbe non avere la bussola", true);
      }
    }, ATTESA_SENSORE_MS);
  }

  // ---------- Movimento ----------
  function avviaMovimento() {
    let ricevuto = false;

    window.addEventListener("devicemotion", (evento) => {
      const assi = S.scegliAssi(evento.acceleration, evento.accelerationIncludingGravity);
      if (assi === null) return;
      const totale = S.accelerazioneTotale(assi.x, assi.y, assi.z);
      if (!ricevuto || assi.conGravita !== stato.conGravita) {
        ricevuto = true;
        stato.conGravita = assi.conGravita;
        scriviStato(
          elementi.statoMovimento,
          assi.conGravita
            ? "Accelerometro attivo (gravità inclusa: da fermo circa 9,8 m/s²)"
            : "Accelerometro attivo (senza gravità: da fermo circa 0 m/s²)",
          false,
        );
      }
      stato.accelerazione = totale;
      stato.massima = S.aggiornaMassimo(stato.massima, totale);
      prenotaDisegno();

      // Swing: si usa l'accelerazione senza gravità, così la soglia vale per tutti i telefoni.
      const netta = A.accelerazioneNetta(totale, assi.conGravita);
      const esito = A.aggiornaSwing(stato.swing, netta, stato.direzione);
      stato.swing = esito.stato;
      if (esito.swing) {
        mostraTaglio(A.risultatoSwing(esito.swing, stato.armaScelta));
      }
    });

    setTimeout(() => {
      if (!ricevuto) {
        scriviStato(elementi.statoMovimento, "Nessun dato: il dispositivo potrebbe non avere l'accelerometro", true);
      }
    }, ATTESA_SENSORE_MS);
  }

  // ---------- Armi ----------
  // Le carte si creano dai dati di armi.js, così i valori stanno in un posto solo.
  function creaCarteArmi() {
    for (const arma of A.ARMI) {
      const carta = document.createElement("button");
      carta.type = "button";
      carta.className = "carta";
      carta.dataset.arma = arma.id;

      const kanji = document.createElement("span");
      kanji.className = "carta-kanji";
      kanji.lang = "ja";
      kanji.setAttribute("aria-hidden", "true");
      kanji.textContent = arma.kanji;

      const nome = document.createElement("span");
      nome.className = "carta-nome";
      nome.textContent = arma.nome;

      const dati = document.createElement("span");
      dati.className = "carta-dati";
      dati.textContent = A.formattaDistanza(arma.raggioMassimo) + " · " + arma.spicchio + "°";

      carta.append(kanji, nome, dati);
      carta.addEventListener("click", () => scegliArma(arma.id));
      elementi.carteArmi.append(carta);
    }
    segnaArmaScelta();
  }

  function scegliArma(id) {
    const arma = A.trovaArma(id);
    if (arma === null) return;
    stato.armaScelta = arma;
    segnaArmaScelta();
  }

  function segnaArmaScelta() {
    for (const carta of elementi.carteArmi.children) {
      carta.setAttribute("aria-pressed", String(carta.dataset.arma === stato.armaScelta.id));
    }
  }

  function mostraTaglio(risultato) {
    elementi.invitoTaglio.hidden = true;
    elementi.valoriTaglio.hidden = false;
    elementi.taglioArma.textContent = risultato.arma.kanji + " " + risultato.arma.nome;
    elementi.taglioPotenza.textContent = A.formattaPotenza(risultato.potenza);
    elementi.taglioDirezione.textContent = S.formattaGradi(risultato.direzione);
    elementi.taglioRaggio.textContent = A.formattaDistanza(risultato.raggio);
    elementi.taglioSpicchio.textContent = risultato.spicchio + "°";

    // breve lampeggio rosso del pannello (si fa ripartire a ogni taglio)
    elementi.pannelloTaglio.classList.remove("appena");
    void elementi.pannelloTaglio.offsetWidth;
    elementi.pannelloTaglio.classList.add("appena");
  }

  // ---------- Permessi ----------
  // Su iPhone requestPermission() va chiamato subito dentro il tocco
  // sul pulsante: per questo le due richieste partono insieme, prima di ogni await.
  function chiediPermesso(classeEvento) {
    if (!S.serveRichiestaPermesso(classeEvento)) {
      return Promise.resolve("granted"); // Android e browser che non lo chiedono
    }
    return classeEvento.requestPermission().catch(() => "denied");
  }

  async function attivaSensori() {
    elementi.attiva.disabled = true;

    const richiestaOrientamento = chiediPermesso(window.DeviceOrientationEvent);
    const richiestaMovimento = chiediPermesso(window.DeviceMotionEvent);
    const [orientamento, movimento] = await Promise.all([richiestaOrientamento, richiestaMovimento]);

    elementi.inizio.hidden = true;
    elementi.dati.hidden = false;

    avviaGps();

    if (!("DeviceOrientationEvent" in window)) {
      scriviStato(elementi.statoBussola, "Questo browser non ha la bussola", true);
    } else if (orientamento === "granted") {
      avviaBussola();
    } else {
      scriviStato(elementi.statoBussola, "Permesso di orientamento negato", true);
    }

    if (!("DeviceMotionEvent" in window)) {
      scriviStato(elementi.statoMovimento, "Questo browser non ha l'accelerometro", true);
    } else if (movimento === "granted") {
      avviaMovimento();
    } else {
      scriviStato(elementi.statoMovimento, "Permesso di movimento negato", true);
    }
  }

  function azzeraMassimo() {
    stato.massima = null;
    prenotaDisegno();
  }

  // ---------- Avvio ----------
  // GPS, bussola e movimento funzionano solo su pagine https (o su localhost).
  if (!window.isSecureContext) {
    scriviStato(
      elementi.messaggioInizio,
      "Apri la pagina da un indirizzo https: senza, il telefono non dà accesso ai sensori.",
      true,
    );
  }

  creaCarteArmi();
  elementi.attiva.addEventListener("click", attivaSensori);
  elementi.azzera.addEventListener("click", azzeraMassimo);
})();

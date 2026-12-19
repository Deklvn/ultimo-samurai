// Interfaccia: collega la pagina ai sensori del telefono.
// Tutti i calcoli stanno in sensori.js (window.Sensori), qui c'è solo
// la parte che chiede i permessi, ascolta gli eventi e aggiorna lo schermo.

(function () {
  "use strict";

  const S = window.Sensori;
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
  };

  // Ultimi valori letti dai sensori.
  const stato = {
    direzione: null,
    accelerazione: null,
    massima: null,
    conGravita: false,
    disegnoPrenotato: false,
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
    });

    setTimeout(() => {
      if (!ricevuto) {
        scriviStato(elementi.statoMovimento, "Nessun dato: il dispositivo potrebbe non avere l'accelerometro", true);
      }
    }, ATTESA_SENSORE_MS);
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

  elementi.attiva.addEventListener("click", attivaSensori);
  elementi.azzera.addEventListener("click", azzeraMassimo);
})();

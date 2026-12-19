// Interfaccia: collega la pagina ai sensori del telefono.
// Tutti i calcoli stanno in sensori.js (window.Sensori), qui c'è solo
// la parte che chiede i permessi, ascolta gli eventi e aggiorna lo schermo.

(function () {
  "use strict";

  const S = window.Sensori;
  const A = window.Armi;
  const St = window.Strutture;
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
    pannelloStrutture: $("pannello-strutture"),
    statoStrutture: $("stato-strutture"),
    caricamentoStrutture: $("caricamento-strutture"),
    risultatoStrutture: $("risultato-strutture"),
    numeroEdifici: $("numero-edifici"),
    testoEdifici: $("testo-edifici"),
    elencoStrutture: $("elenco-strutture"),
    nessunaStruttura: $("nessuna-struttura"),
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
    posizione: null, // { lat, lon } dall'ultima lettura del GPS
  };

  // Ricerca delle strutture: mai due insieme e almeno 10 s tra una e l'altra.
  const ricerca = {
    inCorso: false,
    ultimaFine: null, // quando è finita l'ultima ricerca (Date.now())
    inAttesa: null, // l'ultimo swing che aspetta il suo turno
    timer: null,
  };

  // Dopo questo tempo senza dati, avvisa che il sensore forse non c'è.
  const ATTESA_SENSORE_MS = 4000;
  // Se il servizio non risponde entro questo tempo, si smette di aspettare.
  const ATTESA_MASSIMA_RICERCA_MS = (St.TIMEOUT_SERVER_S + 10) * 1000;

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
        stato.posizione = { lat: c.latitude, lon: c.longitude };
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
        const risultato = A.risultatoSwing(esito.swing, stato.armaScelta);
        mostraTaglio(risultato);
        chiediRicerca(risultato);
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

  // ---------- Strutture tagliate ----------
  // I calcoli stanno in strutture.js; qui si fa la richiesta e si aggiorna lo schermo.

  // Dopo uno swing: ricorda il taglio (con la posizione di quel momento) e prova a cercare.
  // Se arriva un altro swing mentre si aspetta, vale l'ultimo: una sola richiesta per swing al massimo.
  function chiediRicerca(risultato) {
    const motivo = St.motivoNessunaRicerca(stato.posizione, risultato);
    if (motivo !== null) {
      if (!ricerca.inCorso) scriviStato(elementi.statoStrutture, motivo, true);
      return;
    }
    ricerca.inAttesa = { posizione: { ...stato.posizione }, risultato };
    provaACercare();
  }

  function provaACercare() {
    clearTimeout(ricerca.timer);
    if (ricerca.inCorso || ricerca.inAttesa === null) return;

    const attesa = St.attesaRicerca(ricerca.ultimaFine, Date.now());
    if (attesa > 0) {
      scriviStato(
        elementi.statoStrutture,
        "Per non sovraccaricare il servizio, la ricerca parte tra " + Math.ceil(attesa / 1000) + " s…",
        false,
      );
      ricerca.timer = setTimeout(provaACercare, attesa);
      return;
    }

    const { posizione, risultato } = ricerca.inAttesa;
    ricerca.inAttesa = null;
    cercaStrutture(posizione, risultato);
  }

  async function cercaStrutture(posizione, risultato) {
    const punti = St.poligonoTaglio({
      lat: posizione.lat,
      lon: posizione.lon,
      direzione: risultato.direzione,
      ampiezza: risultato.spicchio,
      raggio: risultato.raggio,
    });
    if (punti === null) return;

    ricerca.inCorso = true;
    mostraCaricamento(true);

    const controllo = new AbortController();
    const timerAttesa = setTimeout(() => controllo.abort(), ATTESA_MASSIMA_RICERCA_MS);
    let esito;
    try {
      const risposta = await fetch(St.URL_OVERPASS, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: St.corpoRichiesta(St.costruisciRichiesta(punti)),
        signal: controllo.signal,
      });
      if (!risposta.ok) {
        esito = { ok: false, messaggio: St.messaggioErrore({ tipo: "http", codice: risposta.status }) };
      } else {
        let json = null;
        try {
          json = await risposta.json();
        } catch {
          json = null; // leggiRisposta lo segnala come risposta non valida
        }
        esito = St.leggiRisposta(json, posizione);
      }
    } catch (errore) {
      esito = {
        ok: false,
        messaggio: St.messaggioErrore({ tipo: errore.name === "AbortError" ? "tempo" : "rete" }),
      };
    } finally {
      clearTimeout(timerAttesa);
      ricerca.inCorso = false;
      ricerca.ultimaFine = Date.now();
    }

    mostraCaricamento(false);
    mostraStrutture(esito, risultato);
    provaACercare(); // se nel frattempo è arrivato un altro swing
  }

  function mostraCaricamento(attivo) {
    elementi.caricamentoStrutture.hidden = !attivo;
    elementi.pannelloStrutture.setAttribute("aria-busy", String(attivo));
    if (attivo) {
      elementi.statoStrutture.hidden = true;
      elementi.risultatoStrutture.hidden = true;
    }
  }

  function mostraStrutture(esito, risultato) {
    elementi.statoStrutture.hidden = false;
    if (!esito.ok) {
      scriviStato(elementi.statoStrutture, esito.messaggio, true);
      return;
    }

    scriviStato(
      elementi.statoStrutture,
      "Taglio di " + A.formattaDistanza(risultato.raggio) + " verso " + S.formattaGradi(risultato.direzione) + ".",
      false,
    );
    elementi.numeroEdifici.textContent = St.formattaNumero(esito.edifici);
    elementi.testoEdifici.textContent = St.testoEdifici(esito.edifici);

    elementi.elencoStrutture.replaceChildren(
      ...esito.strutture.map((struttura) => {
        const voce = document.createElement("li");
        const nome = document.createElement("span");
        nome.className = "struttura-nome";
        nome.textContent = struttura.nome; // textContent: il nome non viene mai letto come HTML
        const dettagli = document.createElement("span");
        dettagli.className = "struttura-dettagli";
        dettagli.textContent = struttura.tipo + " · " + A.formattaDistanza(struttura.distanza);
        voce.append(nome, dettagli);
        return voce;
      }),
    );
    elementi.elencoStrutture.hidden = esito.strutture.length === 0;
    elementi.nessunaStruttura.hidden = esito.strutture.length > 0;
    elementi.risultatoStrutture.hidden = false;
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

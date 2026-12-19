# Regole del progetto

## Come comunicare
- Sono uno studente e sto imparando: spiegami le cose in italiano, in modo semplice.

## Flusso di lavoro (obbligatorio)
- Non lavorare mai direttamente su main: crea sempre un branch con un nome che descrive il lavoro.
- Prima di creare un branch, passa su main e aggiornalo con git pull, poi crea il branch da lì.
- Ogni modifica finisce in una pull request aperta con gh. Non fare mai il merge: lo faccio io dopo la revisione.
- Prima di ogni comando che modifica qualcosa, spiegami in una frase cosa fa.
- Fai solo quello che ti chiedo. Se pensi che serva altro, proponilo, ma non farlo.

## Codice e test
- Ogni funzione nuova deve avere test che controllano risultati precisi.
- Separa la logica dall'interfaccia, così la logica si può testare da sola.
- Fai girare i test prima di aprire la PR.

## Sicurezza
- Il repository è pubblico: non scrivere mai password, token, chiavi o dati personali nel codice o nei commit.
- Non cancellare mai branch o file su GitHub senza chiedermelo.

## Descrizione della PR
Ogni PR deve spiegare: cosa cambia, perché, come è stato testato, e cosa devo controllare io in revisione.

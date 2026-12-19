# ultimo-samurai

[Una o due frasi: cosa fa il progetto e a chi serve.]

## Come si usa

[Come si avvia il progetto, con un esempio.]

## Test

I test si lanciano così:

- Python: `pytest`
- JavaScript: `node --test`

A ogni pull request e a ogni push su `main`, GitHub Actions li fa girare in automatico
(vedi `.github/workflows/tests.yml`). Se non ci sono ancora test, il controllo passa comunque.

## Cosa c'è già nel progetto

Questo progetto è nato dal template [factory-template](https://github.com/Deklvn/factory-template):

- `CLAUDE.md`: le regole che Claude Code segue in questo progetto.
- `.claude/settings.json`: fa partire Claude Code nella modalità che chiede il permesso.
- `.gitignore`: esclude i file da non salvare per Python e Node.
- `.github/workflows/tests.yml`: fa girare i test in automatico.

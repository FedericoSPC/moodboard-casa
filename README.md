# Moodboard casa

Moodboard condiviso per arredare casa: ognuno dà il proprio giudizio (Sì / Forse / No) e una nota, stanze e temi sono comuni.
Foto e dati stanno su Supabase (privati, solo per chi è nella tabella `members`); questa repository contiene solo il codice.

- `docs/` · la pagina, pubblicata con GitHub Pages
- `estensione/` · estensione Chrome: clic destro su un'immagine › **Aggiungi al moodboard casa**
- `supabase/schema.sql` · tabelle, regole di accesso e spazio per le foto

## Installare l'estensione
1. Scarica la repository (pulsante verde **Code › Download ZIP**) e scompattala.
2. In Chrome apri `chrome://extensions` e attiva **Modalità sviluppatore** (in alto a destra).
3. **Carica estensione non pacchettizzata** › scegli la cartella `estensione`.
4. Clicca l'icona dell'estensione (fissala con la puntina) e accedi con email e password.

Da quel momento: clic destro su una foto in qualsiasi sito › **Aggiungi al moodboard casa** › scegli giudizio, stanze, temi › **Salva**.
La foto compare subito nel moodboard, per entrambi. Su video e reel salva il fotogramma visibile.

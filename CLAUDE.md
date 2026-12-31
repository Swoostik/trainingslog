# Regeln für dieses Repository

**Dieses Repository ist öffentlich.** Nie hinein gehören: Trainingsdaten, Sicherungen, Startdateien, Notizen, Namen, Gesundheitsangaben, Zugangsdaten, Links zu Claude-Sitzungen (auch nicht in Commit-Nachrichten). Testdaten sind erfunden.

- Oberfläche und Kommentare auf Deutsch.
- Kein Build-Schritt, kein Paketmanager, keine Fremdbibliotheken, nichts von fremden Servern. Die Content Security Policy in `index.html` nicht lockern.
- Bei jeder Änderung an der App `VERSION` in `sw.js` erhöhen, neue Dateien in `DATEIEN` eintragen.
- Schema ändern heißt: neue Migration in `js/db.js` anhängen, bestehende nie ändern. Ändert sich die Sicherung, `FORMAT_VERSION` in `js/daten.js` erhöhen und alte Versionen weiter lesen können.
- Stammdaten werden ausgeblendet oder archiviert, nie gelöscht. Einheiten verweisen darauf.
- Fehler beim Speichern immer anzeigen, nie verschlucken.
- Vor jedem Commit: `node --test` und `python3 tests/e2e.py`.

## Datenmodell

- Korn ist der Satz: `{id, v, vid, ger, w, t}`. `v` ist `[kg, Wdh]` oder ein einzelner Wert, bei Dauer auch `[min, km, hm]` (km und hm freiwillig, km darf `null` sein), `vid` die Variante, `w` Aufwärmsatz, `t` Zeitstempel.
- `ger` verweist auf `geraete` (Gerät je Studio, etwa Kabelturm oder Dual-Kabelturm). Das Feld ist angelegt und noch leer, die Auswahl fehlt noch.
- Kabelzug, Maschine und Multipresse sind nur innerhalb eines Studios vergleichbar (`EQ_LOCAL`), freie Gewichte überall.
- Neue Schlüssel sind UUIDs. Übungen aus dem Katalog behalten den Katalogschlüssel.

## Gestaltung

Farbe zeigt die Muskelgruppe, hell wie dunkel. Bernstein nur im dunklen Modus und nur für das, was gerade dran ist.

# Trainingslog

Eine kleine Web-App, um Krafttraining im Studio zu erfassen. Sie läuft auf dem iPhone vom Home-Bildschirm, funktioniert ohne Netz und speichert alles nur auf dem Gerät. Es gibt keinen Server, kein Konto und keine Übertragung.

**Installieren:** Adresse in Safari öffnen, „Teilen“, „Zum Home-Bildschirm“. Erst danach Daten erfassen, denn Browser und installierte App haben getrennte Speicher.

**Sichern:** Nach jeder Einheit bietet die App zwei Dateien an: eine vollständige Sicherung (JSON) und `saetze.csv` für Excel und Power BI.

**Aufbau:** HTML, CSS und JavaScript ohne Build-Schritt und ohne Fremdbibliotheken.

| Datei | Aufgabe |
|---|---|
| `js/app.js` | Oberfläche und Ablauf |
| `js/db.js` | Datenbank im Gerät (IndexedDB) und Schema-Versionen |
| `js/daten.js` | Sicherung, Prüfung beim Einspielen, CSV |
| `js/katalog.js` | Übungskatalog mit Varianten |
| `js/statistik.js` | Rekorde, Verläufe, Häufigkeit |
| `js/diagramme.js` | Diagramme als SVG |
| `js/basis.js` | Konstanten und Helfer |
| `sw.js` | Offline-Betrieb und Updates |

**Testen:** `node --test` für die Datenlogik, `python3 tests/e2e.py` für den Ablauf im Browser.

Schriften: Poppins und DM Sans, SIL Open Font License, Lizenztexte in `fonts/`.

"""Bedientest im Browser mit erfundenen Daten. Aufruf: python3 tests/e2e.py [Ordner für Bilder]
Braucht Python mit Playwright und ein installiertes Chrome. Gehört nicht zur App."""
import http.server, json, pathlib, shutil, sys, tempfile, threading, functools
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BILD = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
tmp = pathlib.Path(tempfile.mkdtemp()); web = tmp / "app"
shutil.copytree(ROOT, web, ignore=shutil.ignore_patterns(".git", "tests"))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(web)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://localhost:%d/" % srv.server_port
fehl, konsole = [], []
def ok(name, b, info=""):
    print(("ok    " if b else "FEHLT ") + name + (" | " + str(info) if info != "" and not b else ""))
    if not b: fehl.append(name)
START = {"format": "trainingslog-sicherung", "version": 1, "erstellt": "2026-01-01T00:00:00Z", "app": "Test", "daten": {
  "uebungen": [
    {"id": "bankdruecken", "name": "Bankdrücken", "cat": "Brust", "kind": "wr", "variants": [{"id": "kh", "name": "Kurzhantel", "eq": "hantel", "wt": "pro Seite", "step": 2.5}]},
    {"id": "rudern", "name": "Rudern", "cat": "Rücken", "kind": "wr", "variants": [{"id": "eng", "name": "Kabel eng", "eq": "kabel", "wt": "gesamt", "step": 5}, {"id": "breit", "name": "Kabel breit", "eq": "kabel", "wt": "gesamt", "step": 5}]},
    {"id": "schulterm", "name": "Schulterdrücken", "cat": "Schulter", "kind": "wr", "variants": [{"id": "m", "name": "Maschine", "eq": "maschine", "wt": "gesamt", "step": 1000}]},
    {"id": "plank", "name": "Plank", "cat": "Core", "kind": "s", "variants": [{"id": "z", "name": "Zeit", "eq": "zeit", "wt": "", "step": 5}]}],
  "plaene": [{"id": "pa", "code": "TA", "name": "Tag A", "items": [["bankdruecken", "kh"], ["rudern", "eng"], ["schulterm", "m"], ["plank", "z"]]}],
  "studios": [{"id": "s1", "name": "Studio Eins"}, {"id": "s2", "name": "Studio Zwei"}], "geraete": [],
  "einheiten": [{"id": "e1", "d": "2026-01-05", "start": 0, "ts": 0, "plan": "pa", "code": "TA", "st": "s1", "min": 50, "note": "", "herkunft": "excel", "items": [
    {"ex": "bankdruecken", "vid": "kh", "ord": 1, "status": "done", "note": "", "sets": [{"id": "a1", "v": [20, 12], "vid": "kh", "ger": None, "w": True}, {"id": "a2", "v": [25, 10], "vid": "kh", "ger": None}]},
    {"ex": "rudern", "vid": "eng", "ord": 2, "status": "done", "note": "", "sets": [{"id": "a3", "v": [60, 10], "vid": "eng", "ger": None}]}]}], "lauf": None}}
datei = tmp / "start.json"; datei.write_text(json.dumps(START), encoding="utf-8")
UEBER = "()=>{const b=[],m=document.querySelector('#main');if(document.documentElement.scrollWidth>innerWidth+1||m.scrollWidth>m.clientWidth+1)b.push('Seite');document.querySelectorAll('.btn,.tab,.vchip,.seg button,.pill,.chip,.num,.bar h1,.knopf').forEach(e=>{if(e.offsetWidth&&e.scrollWidth>e.clientWidth+1)b.push(e.className+':'+e.textContent.slice(0,24));});return b;}"
KONTRAST = """()=>{const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 const rgb=(f,u)=>{c.fillStyle='rgb('+u.join(',')+')';c.fillRect(0,0,1,1);c.fillStyle=f;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3);};
 const L=p=>{const g=p.map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*g[0]+.7152*g[1]+.0722*g[2]};
 const grund=e=>{const k=[];for(let x=e;x;x=x.parentElement)k.push(getComputedStyle(x).backgroundColor);return k.reverse().reduce((u,f)=>rgb(f,u),[255,255,255]);};
 const out=[];document.querySelectorAll('#app *').forEach(e=>{if(!e.offsetWidth||e.closest('[disabled]')||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return;
  const u=grund(e),f=rgb(getComputedStyle(e).color,u),a=L(u),b=L(f),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),s=getComputedStyle(e),gross=parseFloat(s.fontSize)>=18.6&&+s.fontWeight>=700;
  if(k<(gross?3:4.5))out.push(e.className+':'+e.textContent.trim().slice(0,20)+' '+k.toFixed(2));});return [...new Set(out)];}"""
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=shutil.which("google-chrome"), args=["--no-sandbox"])
    def neu(w=390, **k):
        c = br.new_context(viewport={"width": w, "height": 760}, locale="de-DE", timezone_id="Europe/Berlin", device_scale_factor=2, has_touch=True, is_mobile=True, accept_downloads=True, **k)
        p = c.new_page(); p.on("pageerror", lambda e: konsole.append(str(e))); p.on("console", lambda m: konsole.append(m.text) if m.type == "error" else None)
        p.goto(URL); p.wait_for_selector("#main h1"); return c, p
    def ein(p, f=datei):
        p.set_input_files("#datei", str(f)); p.click('[data-a="einspielen"]'); p.wait_for_selector(".plan")
    def warte(p, ausdruck):   # wait_for_function braucht eval, das verbietet die Content Security Policy der App
        for _ in range(100):
            if p.evaluate(ausdruck): return
            p.wait_for_timeout(100)
        raise TimeoutError(ausdruck)
    def bereit(p): warte(p, "!!navigator.serviceWorker.controller")
    def kurve(p, *wahl):
        """Kurve über die Stufen wählen, etwa ("cat", "Brust"), ("ex", "bankdruecken")"""
        for stufe, wert in wahl:
            if p.locator(f'[data-a="stat-auf"][data-v="{stufe}"]').get_attribute("aria-expanded") != "true": p.click(f'[data-a="stat-auf"][data-v="{stufe}"]')
            p.click(f'[data-a="stat-wahl"][data-s="{stufe}"][data-v="{wert}"]')
    T = lambda p, s: (p.inner_text(s)).replace("\u00a0", " ")
    c, p = neu()
    ok("Leerer Start bietet beide Wege", p.locator('[data-a="datei"]').count() == 1 and p.locator('[data-a="leer-start"]').count() == 1)
    kaputt = tmp / "k.json"; kaputt.write_text("{nix"); p.set_input_files("#datei", str(kaputt)); p.wait_for_selector("#sheet h2")
    ok("Kaputte Datei wird abgelehnt", "nicht verwendbar" in T(p, "#sheet")); p.click('[data-a="sheet-close"]')
    ein(p); ok("Startdatei eingespielt", "Tag A" in T(p, "#main"))
    p.click(".plan"); ok("Vorwerte in der Liste", "20 × 12" in T(p, '[data-a="open"] >> nth=0'))
    p.click('[data-a="open"] >> nth=0')
    ok("Vorbelegung samt Aufwärmsatz", p.input_value("#feld-gewicht") == "20" and p.is_checked("#warm"))
    p.click('[data-a="save"]'); warte(p, "document.querySelector('#toast').textContent==='Satz 1 gespeichert.'"); ok("Speichern bestätigt", True)
    ok("Zweiter Satz vorbelegt, kein Aufwärmsatz", p.input_value("#feld-gewicht") == "25" and not p.is_checked("#warm"))
    p.click('[data-f="feld-gewicht"][data-d="1"]'); p.click('[data-a="save"]'); ok("Schrittweite 2,5", "27,5 × 10" in T(p, ".sr.saved >> nth=1"))
    p.fill("#notiz-uebung", "Testnotiz"); p.fill("#feld-wdh", "0"); p.click('[data-a="save"]'); ok("0 Wiederholungen abgelehnt", p.locator(".sr.saved").count() == 2)
    p.wait_for_timeout(700)
    # Abbruch mitten in der Einheit: Fenster hart schließen, neu öffnen
    p.close(); p = c.new_page(); p.on("pageerror", lambda e: konsole.append(str(e))); p.goto(URL); p.wait_for_selector(".sr.saved")
    ok("Abbruchtest: Einheit, Sätze und Notiz sind nach Neustart da", p.locator(".sr.saved").count() == 2 and p.input_value("#notiz-uebung") == "Testnotiz")
    p.click('[data-a="done"]'); p.click('[data-a="open"] >> nth=2'); p.fill("#feld-gewicht", "1000"); p.click('[data-f="feld-gewicht"][data-d="1"]'); ok("Tausender ohne Punkt", p.input_value("#feld-gewicht") == "2000"); p.click('#hd .back')
    p.click('[data-a="open"] >> nth=1'); p.click('[data-a="save"]'); p.click('[data-a="var"] >> nth=1'); p.click('[data-a="save"]'); ok("Variantenwechsel im Satz", "Kabel eng" in T(p, ".sr.saved >> nth=0"))
    p.click('[data-a="var-more"]'); ok("Weitere Varianten aus dem Katalog", p.locator('#sheet [data-kat]').count() > 0); p.click('#sheet [data-kat] >> nth=0'); ok("Katalog-Variante gewählt", p.locator('.vchip[data-a="var"]').count() == 3)
    p.click('#hd .back'); p.click('[data-a="add"]'); p.fill("#pick-q", "trizeps"); p.click('#pick-list [data-a="pick-kat"] >> nth=0'); p.click('[data-a="save"]'); p.click('[data-a="done"]')
    p.click('[data-a="finish"]'); p.fill("#notiz-einheit", "Einheit ok")
    p.click('#main [data-a="studio"]'); p.click('[data-a="studio-set"][data-id="s2"]'); ok("Studiowechsel im Abschluss", "Studio Zwei" in T(p, "#main")); p.click('#main [data-a="studio"]'); p.click('[data-a="studio-set"][data-id="s1"]'); p.click('[data-a="end"]'); p.wait_for_selector('#sheet [data-a="sichern"]')
    # Sicherung
    with p.expect_download() as d1:
        p.click('#sheet [data-a="sichern"]')
    sich = tmp / "s.json"; p.wait_for_timeout(500); erste = d1.value
    if not erste.suggested_filename.endswith(".json"): ok("JSON kommt zuerst", False)
    erste.save_as(sich); S = json.loads(sich.read_text(encoding="utf-8"))
    E = [x for x in S["daten"]["einheiten"] if x["id"] != "e1"][0]
    ok("Sicherung enthält die Einheit mit Notizen und Zeitstempeln", E["note"] == "Einheit ok" and E["items"][0]["note"] == "Testnotiz" and all("t" in o and o["ger"] is None for it in E["items"] for o in it["sets"]))
    ok("Laufende Einheit ist geleert", S["daten"]["lauf"] is None)
    # Verlauf und Korrektur
    p.click('.tab[data-t="verlauf"]'); ok("Verlauf zeigt beide", p.locator('[data-a="einheit"]').count() == 2); p.click('[data-a="einheit"] >> nth=0'); p.click('[data-a="einheit-edit"]'); p.click('[data-a="open"] >> nth=0'); p.click('.sr.saved >> nth=1'); p.fill("#feld-gewicht", "30"); p.click('[data-a="save"]'); p.click('#hd .back'); p.click('[data-a="finish"]'); p.click('[data-a="end"]'); p.wait_for_selector('[data-a="einheit-edit"]'); ok("Korrektur gespeichert", "30 × 10" in T(p, "#main"))
    # Wiederherstellung
    vorher = S["daten"]
    p.click('#hd .back'); p.click('[data-a="einheit"] >> nth=0'); p.click('[data-a="einheit-del-ask"]'); p.click('[data-a="einheit-del"]'); warte(p, "document.querySelectorAll('[data-a=einheit]').length===1")
    c2, q = neu(); ein(q, sich); q.click('[data-a="tab"][data-t="settings"]')
    with q.expect_download() as d2: q.click('[data-a="sichern"]')
    d2.value.save_as(tmp / "s2.json"); N = json.loads((tmp / "s2.json").read_text(encoding="utf-8"))["daten"]
    ok("Wiederherstellungstest: neues Gerät hat exakt denselben Bestand", N == vorher)
    # Einspielen ist alles oder nichts
    schlecht = json.loads(json.dumps(START)); schlecht["daten"]["einheiten"][0]["st"] = "weg"; kaputt.write_text(json.dumps(schlecht)); q.set_input_files("#datei", str(kaputt)); q.wait_for_selector("#sheet h2"); ok("Unstimmige Datei ändert nichts", "nichts verändert" in T(q, "#sheet")); q.click('[data-a="sheet-close"]')
    # Ergänzen: Eigenes bleibt, Fehlendes kommt dazu, die laufende Einheit läuft weiter
    mehr = json.loads(json.dumps(START)); alt = json.loads(json.dumps(mehr["daten"]["einheiten"][0])); alt.update(id="e0", d="2025-12-01")
    for it in alt["items"]:
        for o in it["sets"]: o["id"] = "z" + o["id"]
    mehr["daten"]["einheiten"].append(alt); mehr["daten"]["uebungen"][0]["name"] = "Fremder Name"
    zusatz = tmp / "mehr.json"; zusatz.write_text(json.dumps(mehr), encoding="utf-8")
    q.click('#hd .back'); q.click(".plan"); q.click('#hd .back'); q.click('[data-a="tab"][data-t="settings"]')
    q.set_input_files("#datei", str(zusatz)); q.click('#sheet [data-a="ergaenzen"]'); warte(q, "document.querySelector('#toast').textContent==='1 Einheit ergänzt.'")
    q.reload(); q.wait_for_selector("#hd h1"); q.click('#hd .back')
    ok("Ergänzen: laufende Einheit bleibt", q.locator('[data-a="resume"]').count() == 1)
    q.click('.tab[data-t="lib"]'); ok("Ergänzen: eigener Name bleibt", "Fremder Name" not in T(q, "#main"))
    q.click('.tab[data-t="verlauf"]'); ok("Ergänzen: Einheit ist dazugekommen", q.locator('[data-a="einheit"]').count() == 3)
    # Statistik
    q.click('.tab[data-t="stats"]'); ok("Häufigkeit mit Balken", q.locator("svg .balken").count() >= 1); q.click('[data-a="stat-tab"][data-v="verlauf"]'); kurve(q, ("cat", "Brust"), ("ex", "bankdruecken"))
    ok("Auswahl zeigt den Weg zur Kurve", all(w in T(q, ".baum") for w in ("Studio Eins", "Brust", "Bankdrücken", "Kurzhantel")), T(q, ".baum"))
    kurve(q, ("cat", "Rücken")); ok("Gruppe klappt die Übungen auf", q.locator('[data-a="stat-wahl"][data-s="ex"]').count() == 1 and "nur Studio Eins" in T(q, ".chartcard .sub")); kurve(q, ("cat", "Brust"), ("ex", "bankdruecken"))
    ok("Kurve ohne Aufwärmsätze", q.locator("svg .pt").count() == 3 and "20 × 12" not in T(q, ".tb"), T(q, ".tb"))
    q.click('[data-a="stat-tab"][data-v="rekorde"]'); q.click('[data-a="rec-open"][data-id="bankdruecken"]'); ok("Rekord der Übung", "27,5 kg × 10" in T(q, "#main").replace("\n", " "), T(q, "#main")[:200])
    q.click('[data-a="rec-kurve"]'); ok("Vom Rekord zur Kurve", "Bankdrücken" in T(q, ".chartcard h3") and q.locator('.kn[aria-expanded="true"]').count() == 0); q.click('.tab[data-t="start"]'); q.click('[data-a="resume"]'); q.click('[data-a="open"] >> nth=0')
    q.uncheck("#warm"); q.fill("#feld-gewicht", "40"); q.click('[data-a="save"]'); warte(q, "document.querySelector('#toast').textContent==='Neuer Rekord: 40 × 12'"); ok("Rekordhinweis beim Speichern", q.locator(".sr.saved .prm").count() == 1)
    q.click('#hd .back'); q.click('[data-a="finish"]'); q.click('[data-a="discard-ask"]'); q.click('[data-a="discard"]'); q.click('[data-a="tab"][data-t="settings"]'); q.wait_for_timeout(200)
    # Freie Einheit
    q.click('#hd .back'); q.click('[data-a="plan"][data-id=""]'); q.wait_for_selector("#pick-q"); ok("Freie Einheit öffnet gleich die Auswahl", True)
    q.click('#sheet [data-a="sheet-close"]'); ok("Leere freie Einheit erklärt sich", "Noch keine Übung" in T(q, "#main")); q.click('[data-a="add"]'); q.click('#pick-list [data-ex="rudern"]')
    ok("Freie Einheit: zuletzt gemachte Variante ist vorgewählt", q.locator('.vchip[aria-pressed="true"]').inner_text() == "Kabel breit")
    q.fill("#feld-gewicht", "35"); q.click('[data-a="save"]'); q.click('[data-a="done"]'); q.click('[data-a="finish"]'); q.click('[data-a="end"]'); q.click('#sheet [data-a="sheet-close"]')
    q.click('.tab[data-t="verlauf"]'); ok("Freie Einheit steht im Verlauf", "Frei" in T(q, "#main") and q.locator('[data-a="einheit"]').count() == 4); q.click('.tab[data-t="start"]'); q.click('[data-a="plan"][data-id=""]'); q.click('#pick-list [data-ex="rudern"]')
    ok("Freie Einheit: Vorwerte aus der letzten Einheit", q.input_value("#feld-gewicht") == "35"); q.screenshot(path=str(tmp / "frei.png")); q.click('#hd .back'); q.click('[data-a="finish"]'); q.click('[data-a="discard-ask"]'); q.click('[data-a="discard"]')
    q.click('[data-a="tab"][data-t="settings"]')
    # Satz entfernen mit Rückgängig, Strecke und Höhenmeter
    q.click('#hd .back'); q.click('[data-a="plan"][data-id=""]'); q.fill("#pick-q", "incline"); q.click('#pick-list [data-ex="incline"]'); ok("Zusatzfelder leer, nicht vorbelegt", q.input_value("#feld-km") == "" and q.input_value("#feld-hm") == "")
    q.fill("#feld-zeit", "20"); q.click('[data-a="save"]'); ok("Zusatzfelder sind freiwillig", "20 min" in T(q, ".sr.saved") and "km" not in T(q, ".sr.saved"))
    q.fill("#feld-km", "1,2,3"); q.click('[data-a="save"]'); ok("Unlesbare Strecke wird abgelehnt", q.locator(".sr.saved").count() == 1)
    q.fill("#feld-zeit", "15"); q.fill("#feld-km", "1,85"); q.fill("#feld-hm", "120"); q.click('[data-a="save"]'); ok("Strecke und Höhenmeter gespeichert", "15 min · 1,85 km · 120 hm" in T(q, ".sr.saved >> nth=1"), T(q, ".sr.saved >> nth=1"))
    q.click('[data-a="set-weg"] >> nth=0'); warte(q, "document.querySelector('#toast').textContent.startsWith('Satz 1 entfernt.')"); ok("Satz mit einem Tipp entfernt", q.locator(".sr.saved").count() == 1 and "15 min" in T(q, ".sr.saved"))
    q.click('#toast [data-a="zurueck"]'); ok("Rückgängig stellt Satz an alter Stelle her", q.locator(".sr.saved").count() == 2 and "20 min" in T(q, ".sr.saved >> nth=0"))
    warte(q, "document.querySelector('#toast').textContent==='Satz ist wieder da.'"); q.click('[data-a="set-weg"] >> nth=0'); warte(q, "document.querySelector('#toast').textContent.startsWith('Satz 1 entfernt.')"); q.reload(); q.wait_for_selector(".sr.saved"); ok("Entfernt bleibt entfernt nach Neustart", q.locator(".sr.saved").count() == 1)
    q.click('.sr.saved'); ok("Beim Ändern stehen Strecke und Höhe im Feld", q.input_value("#feld-km") == "1,85" and q.input_value("#feld-hm") == "120"); q.click('[data-a="edit-cancel"]')
    q.click('[data-a="done"]'); q.click('[data-a="finish"]'); q.click('[data-a="end"]'); q.click('#sheet [data-a="sheet-close"]')
    q.click('.tab[data-t="stats"]'); q.click('[data-a="stat-tab"][data-v="verlauf"]'); kurve(q, ("cat", "Cardio"), ("ex", "incline")); q.click('[data-a="stat-metric"][data-v="km"]'); ok("Statistik zeigt Strecke", "1,85 km" in T(q, ".tiles").replace("\n", " "), T(q, ".tiles"))
    q.click('.tab[data-t="start"]'); q.click('[data-a="tab"][data-t="settings"]')
    # Offline
    bereit(q); c2.set_offline(True); srv_alt = web.rename(tmp / "weg"); q.reload(); q.wait_for_selector("#hd h1"); q.click('#hd .back'); q.click(".plan"); q.click('[data-a="open"] >> nth=0'); q.click('[data-a="save"]'); q.wait_for_selector(".sr.saved")
    ok("Flugmodus-Test: Start und Erfassung ohne Netz", q.locator(".sr.saved").count() == 1); ok("Schriften ohne Netz", q.evaluate("document.fonts.ready.then(()=>document.fonts.check('700 20px Poppins')&&[...document.fonts].every(f=>f.status!=='error'))"))
    (tmp / "weg").rename(web); c2.set_offline(False)
    # Update erst nach Zustimmung
    sw = web / "sw.js"; sw.write_text(sw.read_text(encoding="utf-8").replace('const VERSION="', 'const VERSION="9.9.9";//'), encoding="utf-8")
    q.click('#hd .back'); q.click('#hd .back'); q.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); q.wait_for_selector('[data-a="update"]'); ok("Neue Version wartet auf Zustimmung", True)
    with q.expect_navigation(): q.click('[data-a="update"]')
    q.wait_for_selector('[data-a="resume"]'); q.click('[data-a="tab"][data-t="settings"]'); warte(q, "document.querySelector('#main').innerText.includes('9.9.9')"); ok("Update aktiv, laufende Einheit bleibt", True); c2.close()
    # Speicherfehler wird laut
    p.evaluate("()=>{IDBDatabase.prototype.transaction=function(){throw new Error('Test');};}"); p.click('.tab[data-t="start"]'); p.wait_for_selector("#warnung:not([hidden])"); ok("Speicherfehler wird angezeigt", "fehlgeschlagen" in T(p, "#warnung")); c.close()
    # Leerer Weg
    c, p = neu(); p.fill("#erstes-studio", "Mein Studio"); p.click('[data-a="leer-start"]'); p.click('.tab[data-t="plans"]'); p.click('[data-a="plan-new"]'); p.fill("#np-code", "X1"); p.click('[data-a="plan-create"]'); p.click('[data-a="pi-add"]'); p.fill("#pick-q", "kniebeuge"); p.click('#pick-list [data-a="pick-kat"] >> nth=0'); p.click('#sheet [data-a="sheet-close"]'); p.click('.act [data-a="plan"]'); p.click('[data-a="open"] >> nth=0'); p.click('[data-a="save"]'); ok("Leer beginnen, Plan bauen, Satz erfassen", p.locator(".sr.saved").count() == 1); c.close()
    # Überlauf und Kontrast auf allen Ansichten in beiden Modi
    for w in (320, 390):
        for modus in ("light", "dark"):
            c, p = neu(w, color_scheme=modus); ein(p); p.wait_for_timeout(2500); bad = {}
            def blick(n):
                p.wait_for_timeout(60); r = p.evaluate(UEBER) + p.evaluate(KONTRAST)
                if r: bad[n] = r
                if BILD and w == 390: BILD.mkdir(exist_ok=True); p.screenshot(path=str(BILD / (n + "-" + modus + ".png")))
            blick("start"); p.click(".plan"); blick("liste"); p.click('[data-a="open"] >> nth=1'); p.click('[data-a="save"]'); p.wait_for_timeout(2600); blick("satz"); p.click('#hd .back'); p.click('[data-a="finish"]'); blick("abschluss"); p.click('#hd .back'); p.click('#hd .back')
            for t in ("plans", "lib", "verlauf"): p.click('.tab[data-t="%s"]' % t); blick(t)
            p.click('[data-a="einheit"]'); blick("einheit"); p.click('#hd .back'); p.click('.tab[data-t="stats"]'); blick("haeufigkeit"); p.click('[data-a="stat-tab"][data-v="verlauf"]'); blick("kurve"); p.click('[data-a="stat-tab"][data-v="rekorde"]'); blick("rekorde"); p.click('[data-a="rec-open"] >> nth=0'); blick("rekord"); p.click('#hd .back'); p.click('.tab[data-t="start"]'); p.click('[data-t="settings"]'); blick("einstellungen")
            ok("Breite %d, %s: nichts läuft über, Kontrast reicht" % (w, modus), not bad, bad); c.close()
    br.close()
srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
konsole = [k for k in konsole if "ERR_INTERNET" not in k and "ERR_FAILED" not in k]
ok("Keine Fehler in der Konsole", not konsole, konsole)
print("ERGEBNIS:", "alles in Ordnung" if not fehl else "%d fehlgeschlagen" % len(fehl)); sys.exit(bool(fehl))

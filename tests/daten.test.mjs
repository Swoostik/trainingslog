// Aufruf: node --test     (keine Pakete nötig, alle Werte sind erfunden)
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {sicherungBauen,sicherungPruefen,csvBauen,zaehlen,CSV_SPALTEN} from "../js/daten.js";
import {parseNum,fmtSet} from "../js/basis.js";
import {KAT} from "../js/katalog.js";

const beispiel=()=>({
  uebungen:[{id:"bank",name:"Bankdrücken",cat:"Brust",kind:"wr",variants:[{id:"kh",name:"Kurzhantel",eq:"hantel",wt:"pro Seite",step:2.5}]},
    {id:"plank",name:"Plank",cat:"Core",kind:"s",variants:[{id:"z",name:"Zeit",eq:"zeit",wt:"",step:5}]}],
  plaene:[{id:"p1",code:"A",name:"Tag A",items:[["bank","kh"]]}],studios:[{id:"s1",name:"Studio; \"Eins\""}],geraete:[{id:"g1",studio:"s1",name:"Kabelturm"}],
  einheiten:[{id:"e1",d:"2026-01-02",start:1,plan:"p1",code:"A",st:"s1",note:"Zeile 1\nZeile 2",items:[
    {ex:"bank",vid:"kh",ord:1,note:"",sets:[{id:"x1",v:[12.5,10],vid:"kh",ger:"g1",w:true},{id:"x2",v:[15,8],vid:"kh",ger:null}]},
    {ex:"plank",vid:"z",ord:2,note:"",sets:[{id:"x3",v:[45],vid:"z",ger:null}]}]}],lauf:null});

test("Sicherung übersteht Schreiben und Lesen ohne Verlust",()=>{
  const o=JSON.parse(JSON.stringify(sicherungBauen(beispiel(),"1")));
  const p=sicherungPruefen(o);
  assert.deepEqual(p.fehler,[]);assert.ok(p.ok);
  assert.deepEqual(p.zahlen,zaehlen(beispiel()));assert.equal(p.zahlen.saetze,3);assert.equal(p.zahlen.volumen,245);
  const {lauf,...rest}=o.daten;const {lauf:l2,...soll}=beispiel();assert.deepEqual(rest,soll);
});
test("Fehlerhafte Sicherungen werden abgelehnt",()=>{
  const mit=f=>{const o=JSON.parse(JSON.stringify(sicherungBauen(beispiel(),"1")));f(o);return sicherungPruefen(o).ok;};
  assert.equal(sicherungPruefen(null).ok,false);
  assert.equal(sicherungPruefen({a:1}).ok,false);
  assert.equal(mit(o=>{o.version=99;}),false);
  assert.equal(mit(o=>{delete o.daten.studios;}),false);
  assert.equal(mit(o=>{o.daten.einheiten[0].st="weg";}),false);
  assert.equal(mit(o=>{o.daten.einheiten[0].items[0].sets[0].vid="weg";}),false);
  assert.equal(mit(o=>{o.daten.einheiten[0].items[0].sets[0].v=[12.5];}),false);
  assert.equal(mit(o=>{o.daten.einheiten[0].items[0].sets[0].v=["12",3];}),false);
  assert.equal(mit(o=>{o.daten.einheiten[0].items[0].sets[0].ger="weg";}),false);
  assert.equal(mit(o=>{o.daten.plaene[0].items.push(["weg","kh"]);}),false);
  assert.equal(mit(o=>{o.daten.uebungen.push(o.daten.uebungen[0]);}),false);
  assert.equal(mit(o=>{o.daten.uebungen[0].id='"><script>';}),false);
});
test("CSV: BOM, Semikolon, Dezimalkomma, Maskierung, eine Zeile je Satz",()=>{
  const c=csvBauen(beispiel());
  assert.equal(c.charCodeAt(0),0xFEFF);
  const z=c.slice(1).trimEnd().split("\r\n");
  assert.equal(z.length,4);assert.equal(z[0],CSV_SPALTEN.join(";"));
  assert.ok(z[1].includes(";12,5;pro Seite;10;"));assert.ok(z[1].includes('"Studio; ""Eins"""'));assert.ok(z[1].includes(";Kabelturm;"));
  assert.ok(z[1].includes(";Aufwärmen;"));assert.ok(z[2].includes(";Arbeit;"));assert.ok(z[1].includes("Zeile 1 Zeile 2"));assert.ok(z[3].includes(";;;;45;;"));
});
test("Zahleneingabe versteht Komma und Punkt",()=>{
  assert.equal(parseNum("12,5"),12.5);assert.equal(parseNum("12.5"),12.5);assert.equal(parseNum(" 80 "),80);
  for(const x of ["","abc","-5","1,2,3"])assert.equal(parseNum(x),null);
  assert.equal(fmtSet("wr",[12.5,8]),"12,5 × 8");
});
test("Katalog ist eindeutig und vollständig",()=>{
  assert.equal(new Set(KAT.map(k=>k[0])).size,KAT.length);
  for(const k of KAT){assert.ok(k[5].length);assert.equal(new Set(k[5].map(a=>a[0])).size,k[5].length);for(const a of k[5])assert.ok(a[4]>0);}
});
test("Offline-Liste enthält jede Datei der App",()=>{
  const sw=readFileSync(new URL("../sw.js",import.meta.url),"utf8");
  for(const o of ["js","css","icons","fonts"])for(const f of readdirSync(new URL("../"+o,import.meta.url)))if(!f.endsWith(".txt"))assert.ok(sw.includes('"'+o+"/"+f+'"'),o+"/"+f);
});
test("Freie Einheit ohne Plan übersteht die Sicherung und steht in der CSV",()=>{
  const d=beispiel();d.einheiten[0].plan=null;d.einheiten[0].code="Frei";
  const p=sicherungPruefen(JSON.parse(JSON.stringify(sicherungBauen(d,"1"))));
  assert.deepEqual(p.fehler,[]);assert.ok(p.ok);
  assert.ok(csvBauen(d).includes("Frei"));
});

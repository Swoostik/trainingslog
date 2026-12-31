import test from "node:test";
import assert from "node:assert/strict";
import {reihen,rekorde,neueRekorde,kennzahl,zeitraum,schluesselTeile,kennzahlen} from "../js/statistik.js";
import {zusammenfuehren} from "../js/daten.js";
const V={kh:{id:"kh",eq:"hantel"},m:{id:"m",eq:"maschine"}},va=(e,v)=>V[v];
const E=(id,d,st,vid,...v)=>({id,d,st,start:0,items:[{ex:"x",vid,sets:v.map(a=>a.w?{v:a.v,vid,w:true}:{v:a,vid})}]});
test("Reihen: freie Gewichte über Studios hinweg, Geräte je Studio, ohne Aufwärmsätze",()=>{
  const R=reihen([E("2","2026-02-01","s2","kh",[30,5]),E("1","2026-01-01","s1","kh",{w:true,v:[50,1]},[25,10]),E("3","2026-02-02","s1","m",[60,8]),E("4","2026-02-03","s2","m",[40,8])],va);
  assert.deepEqual(Object.keys(R).sort(),["x/kh","x/m@s1","x/m@s2"]);
  assert.deepEqual(R["x/kh"].map(e=>e.d),["2026-01-01","2026-02-01"]);assert.deepEqual(R["x/kh"][0].sets,[[25,10]]);
  assert.deepEqual(schluesselTeile("x/m@s1"),{ex:"x",vid:"m",st:"s1"});
});
test("Rekord: mehr Gewicht, dann mehr Wiederholungen, Datum des ersten Erreichens",()=>{
  const r=rekorde([{d:"1",sets:[[20,10],[25,5]]},{d:"2",sets:[[25,8],[25,8]]},{d:"3",sets:[[25,8],[20,15]]},{d:"4",sets:[[25,0]]}],"wr",true);
  assert.deepEqual(r.top,{v:[25,8],d:"2"});assert.equal(r.erst,"1");assert.deepEqual(r.schritte.map(s=>s.d),["1","2"]);
  assert.deepEqual(r.e1,{x:31.7,v:[25,8],d:"2"});assert.deepEqual(r.vol,{x:1000,d:"3"});
});
test("Neuer Rekord nur mit Vorwerten, nicht beim Aufwärmen, gegen den eigenen letzten Satz",()=>{
  const R={k:[{d:"1",sets:[[20,10]]}]},f=(s,k="k")=>neueRekorde(s.map(a=>({v:a,vid:"kh"})),()=>k,()=>"wr",R);
  assert.deepEqual(f([[20,10],[20,11],[20,11],[22.5,3]]),[1,3]);assert.deepEqual(f([[99,9]],"neu"),[]);
  assert.deepEqual(neueRekorde([{v:[99,1],vid:"kh",w:true}],()=>"k",()=>"wr",R),[]);
});
test("Kennzahlen und Zeiträume, auch über den Jahreswechsel",()=>{
  assert.equal(kennzahl("wr","vol",[[10,10],[20,0]],true),200);assert.equal(kennzahl("wr","top",[[10,0]],false),null);assert.equal(kennzahl("s","summe",[[30],[20]],false),50);
  const w=zeitraum("w",[{d:"2026-12-31"},{d:"2027-01-01"},{d:"2027-01-04"}],"2027-01-05");
  assert.equal(w.length,12);assert.deepEqual([w[10].lab,w[10].v,w[11].lab,w[11].v],["53",2,"1",1]);
  const m=zeitraum("m",[{d:"2026-02-28"}],"2027-01-31");assert.equal(m[0].a,"2026-02-01");assert.equal(m[0].b,"2026-02-28");assert.equal(m[0].v,1);
});
test("Ergänzen behält Eigenes und fügt nur Fehlendes hinzu, auch mehrfach",()=>{
  const b=(u,e)=>({uebungen:u,plaene:[],studios:[],geraete:[],einheiten:e,lauf:null});
  const alt=b([{id:"x",name:"Eigener Name",variants:[{id:"a"}]}],[{id:"1",note:"geändert"},{id:"neu"}]);
  const m=zusammenfuehren(alt,b([{id:"x",name:"Alt",variants:[{id:"a"},{id:"b"}]},{id:"y",variants:[]}],[{id:"1",note:""},{id:"2"}]));
  assert.equal(m.daten.uebungen[0].name,"Eigener Name");assert.deepEqual(m.daten.uebungen[0].variants.map(v=>v.id),["a","b"]);
  assert.deepEqual(m.daten.einheiten.map(e=>e.id),["1","neu","2"]);assert.equal(m.daten.einheiten[0].note,"geändert");assert.equal(m.neu.einheiten,1);
  const x=(ts,note)=>b([],[{id:"1",herkunft:"excel",ts,note}]);
  assert.equal(zusammenfuehren(x(0,"alt"),x(0,"frisch")).daten.einheiten[0].note,"frisch");assert.equal(zusammenfuehren(x(5,"meins"),x(0,"frisch")).daten.einheiten[0].note,"meins");
  assert.equal(zusammenfuehren(m.daten,alt).neu.einheiten,0);assert.equal(alt.uebungen[0].variants.length,1);
});
test("Strecke und Höhenmeter je Einheit",()=>{
  const R=[{d:"2026-01-01",sets:[[10]]},{d:"2026-01-02",sets:[[10,1.5],[5,.7,40]]},{d:"2026-01-03",sets:[[30,2]]}];
  assert.deepEqual(kennzahlen("min",R).map(k=>k[0]),["top","summe","km","hm"]);
  assert.deepEqual(kennzahlen("min",[R[0]]).map(k=>k[0]),["top","summe"]);
  assert.equal(kennzahl("min","km",R[0].sets),null);assert.equal(kennzahl("min","km",R[1].sets),2.2);
  const r=rekorde(R,"min",false);
  assert.deepEqual(r.km,{x:2.2,d:"2026-01-02"});assert.deepEqual(r.hm,{x:40,d:"2026-01-02"});assert.equal(r.top.v[0],30);
});

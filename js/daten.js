/* Reine Datenlogik ohne Oberfläche und ohne Datenbank: Sicherung, Prüfung, CSV. Getestet in tests/daten.test.mjs. */
import {EQS,KINDS,iso,pad} from "./basis.js";

export const FORMAT="trainingslog-sicherung";
export const FORMAT_VERSION=2; /* 2: Dauer-Sätze dürfen Strecke und Höhenmeter tragen. Version 1 bleibt lesbar. */
export const BESTAND=["uebungen","plaene","studios","geraete","einheiten"];

/* Vollständige Sicherung. daten enthält je Bestand eine Liste, dazu die laufende Einheit. */
export function sicherungBauen(daten,appVersion,jetzt){
  const out={format:FORMAT,version:FORMAT_VERSION,erstellt:(jetzt||new Date()).toISOString(),app:appVersion,daten:{}};
  BESTAND.forEach(function(b){out.daten[b]=daten[b]||[];});
  out.daten.lauf=daten.lauf||null;
  return out;
}

const ID=/^[A-Za-z0-9_.-]{1,80}$/;
const TAG=/^\d{4}-\d{2}-\d{2}$/;

/* Prüft eine Sicherung vollständig, bevor etwas geschrieben wird. Die Datenbank kennt keine Fremdschlüssel, deshalb passiert das hier. */
export function sicherungPruefen(o){
  const f=[];
  const fehler=function(t){if(f.length<20)f.push(t);};
  if(!o||typeof o!=="object"||o.format!==FORMAT)return {ok:false,fehler:["Das ist keine Sicherung dieser App."]};
  if(!Number.isInteger(o.version)||o.version<1)return {ok:false,fehler:["Die Sicherung hat keine gültige Versionsnummer."]};
  if(o.version>FORMAT_VERSION)return {ok:false,fehler:["Die Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren."]};
  const d=o.daten;
  if(!d||typeof d!=="object")return {ok:false,fehler:["Die Sicherung enthält keine Daten."]};
  for(const b of BESTAND)if(!Array.isArray(d[b]))return {ok:false,fehler:["Der Bestand „"+b+"“ fehlt."]};
  const ids={};
  BESTAND.forEach(function(b){
    ids[b]=new Set();
    d[b].forEach(function(x){
      if(!x||typeof x.id!=="string"||!ID.test(x.id)){fehler(b+": ungültiger Schlüssel");return;}
      if(ids[b].has(x.id))fehler(b+": Schlüssel "+x.id+" kommt doppelt vor");
      ids[b].add(x.id);
    });
  });
  if(f.length)return {ok:false,fehler:f};
  const vars={};
  const eq=new Set(EQS.map(function(x){return x[0];}));
  d.uebungen.forEach(function(e){
    vars[e.id]={};
    if(typeof e.name!=="string"||!e.name)fehler("Übung "+e.id+": Name fehlt");
    if(typeof e.cat!=="string")fehler("Übung "+e.id+": Kategorie fehlt");
    if(!KINDS[e.kind])fehler("Übung "+e.id+": unbekannte Messart");
    if(!Array.isArray(e.variants)||!e.variants.length){fehler("Übung "+e.id+": keine Variante");return;}
    e.variants.forEach(function(v){
      if(!v||typeof v.id!=="string"||!ID.test(v.id)||vars[e.id][v.id]){fehler("Übung "+e.id+": Varianten-Schlüssel ungültig oder doppelt");return;}
      if(typeof v.name!=="string"||!eq.has(v.eq)||!(v.step>0)||(v.k&&!KINDS[v.k]))fehler("Übung "+e.id+", Variante "+v.id+": unvollständig");
      vars[e.id][v.id]=v.k||e.kind;
    });
  });
  d.plaene.forEach(function(p){
    if(typeof p.code!=="string"||!p.code||typeof p.name!=="string"||!Array.isArray(p.items)){fehler("Plan "+p.id+": unvollständig");return;}
    p.items.forEach(function(a){if(!Array.isArray(a)||!vars[a[0]]||!vars[a[0]][a[1]])fehler("Plan "+p.code+": verweist auf eine unbekannte Übung oder Variante");});
  });
  d.studios.forEach(function(s){if(typeof s.name!=="string"||!s.name)fehler("Studio "+s.id+": Name fehlt");});
  d.geraete.forEach(function(g){if(typeof g.name!=="string"||!ids.studios.has(g.studio))fehler("Gerät "+g.id+": Name oder Studio fehlt");});
  const einheit=function(s,wo){
    if(!ids.studios.has(s.st))fehler(wo+": unbekanntes Studio");
    if(typeof s.code!=="string")fehler(wo+": Trainingstag fehlt");
    if(!Array.isArray(s.items)){fehler(wo+": keine Übungen");return;}
    s.items.forEach(function(it){
      if(!it||!vars[it.ex]||!vars[it.ex][it.vid]||!Array.isArray(it.sets)){fehler(wo+": unbekannte Übung oder Variante");return;}
      it.sets.forEach(function(o){
        const k=vars[it.ex][o.vid];
        if(!k){fehler(wo+": Satz mit unbekannter Variante");return;}
        const zahl=function(n){return typeof n==="number"&&isFinite(n)&&n>=0;};
        const laenge=Array.isArray(o.v)&&(k==="wr"?o.v.length===2:k==="min"?o.v.length>=1&&o.v.length<=3:o.v.length===1);
        if(!laenge||!o.v.every(function(n,i){return zahl(n)||(k==="min"&&i>0&&n===null);}))fehler(wo+": ungültige Satzwerte bei "+it.ex);
        if(o.ger!=null&&!ids.geraete.has(o.ger))fehler(wo+": Satz mit unbekanntem Gerät");
      });
    });
  };
  d.einheiten.forEach(function(s){
    if(!TAG.test(s.d)){fehler("Einheit "+s.id+": ungültiges Datum");return;}
    einheit(s,"Einheit vom "+s.d);
  });
  if(d.lauf)einheit(d.lauf,"Laufende Einheit");
  return {ok:!f.length,fehler:f,zahlen:zaehlen(d),erstellt:o.erstellt};
}

/* Führt eine Datei in den Bestand ein, ohne Eigenes anzufassen: Was es unter demselben Schlüssel schon gibt, bleibt, wie es ist. */
export function zusammenfuehren(alt,dazu){
  const d=JSON.parse(JSON.stringify(alt)),neu={};
  BESTAND.forEach(function(b){
    const da=new Map(d[b].map(function(x){return [x.id,x];}));
    neu[b]=0;
    dazu[b].forEach(function(x){
      const e=da.get(x.id);
      if(!e){d[b].push(JSON.parse(JSON.stringify(x)));neu[b]++;return;}
      /* Aus der Excel übernommene, in der App nie geänderte Einheiten (ts 0) darf eine neuere Fassung der Datei auffrischen. */
      if(b==="einheiten"&&e.herkunft==="excel"&&x.herkunft==="excel"&&!e.ts){d[b][d[b].indexOf(e)]=JSON.parse(JSON.stringify(x));return;}
      if(b==="uebungen")x.variants.forEach(function(v){if(!e.variants.some(function(w){return w.id===v.id;}))e.variants.push(JSON.parse(JSON.stringify(v)));});
    });
  });
  return {daten:d,neu:neu};
}
export function zaehlen(d){
  let saetze=0,volumen=0,letzte="";
  const art={};
  d.uebungen.forEach(function(e){e.variants.forEach(function(v){art[e.id+"/"+v.id]=v.k||e.kind;});});
  d.einheiten.forEach(function(s){
    if(s.d>letzte)letzte=s.d;
    s.items.forEach(function(it){it.sets.forEach(function(o){saetze++;if(art[it.ex+"/"+o.vid]==="wr")volumen+=o.v[0]*o.v[1];});});
  });
  return {uebungen:d.uebungen.length,plaene:d.plaene.length,studios:d.studios.length,einheiten:d.einheiten.length,saetze:saetze,volumen:Math.round(volumen*100)/100,letzte:letzte};
}

/* CSV für Excel und Power BI: eine Zeile je Satz, Semikolon, Dezimalkomma, UTF-8 mit BOM */
export const CSV_SPALTEN=["Satz_ID","Einheit_ID","Datum","Trainingstag","Studio","Reihenfolge","Uebung_ID","Uebung","Kategorie","Variante_ID","Variante","Geraet","Geraet_im_Studio","Messart","Satz_Nr","Satzart","Gewicht_kg","Gewichtstyp","Wiederholungen","Dauer_s","Dauer_min","Uhrzeit","Notiz_Uebung","Notiz_Einheit","Herkunft","Strecke_km","Hoehenmeter"];
function feld(x){
  if(x==null||x==="")return "";
  if(typeof x==="number")return String(Math.round(x*100)/100).replace(".",",");
  const t=String(x).replace(/\r?\n/g," ");
  return /[;"]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;
}
export function csvBauen(d){
  const E={},S={},G={},Q={};
  d.uebungen.forEach(function(e){E[e.id]=e;});
  d.studios.forEach(function(s){S[s.id]=s;});
  d.geraete.forEach(function(g){G[g.id]=g;});
  EQS.forEach(function(q){Q[q[0]]=q[1];});
  const Z=[CSV_SPALTEN.join(";")];
  d.einheiten.slice().sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:(a.start||0)-(b.start||0);}).forEach(function(s){
    s.items.forEach(function(it){
      const e=E[it.ex];
      it.sets.forEach(function(o,i){
        const v=e.variants.find(function(x){return x.id===o.vid;}),k=v.k||e.kind,t=o.t?new Date(o.t):null;
        Z.push([o.id,s.id,s.d,s.code,S[s.st].name,it.ord,e.id,e.name,e.cat,v.id,v.name,Q[v.eq],o.ger?G[o.ger].name:"",KINDS[k],i+1,o.w?"Aufwärmen":"Arbeit",
          k==="wr"?o.v[0]:"",k==="wr"?(v.wt||"gesamt"):"",k==="wr"?o.v[1]:k==="r"?o.v[0]:"",k==="s"?o.v[0]:"",k==="min"?o.v[0]:"",
          t?pad(t.getHours())+":"+pad(t.getMinutes()):"",it.note||"",s.note||"",s.herkunft==="excel"?"Excel":"App",k==="min"?o.v[1]:"",k==="min"?o.v[2]:""].map(feld).join(";"));
      });
    });
  });
  return "\uFEFF"+Z.join("\r\n")+"\r\n";
}
export function dateinamen(jetzt){return {json:"fitness-sicherung-"+iso(jetzt||new Date())+".json",csv:"saetze.csv"};}

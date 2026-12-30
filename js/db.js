/* Zugriff auf die Datenbank im Handy (IndexedDB). Schreibzugriffe laufen nacheinander, jeder in einer eigenen Transaktion. */
const NAME="trainingslog";
/* Schema-Versionen. Bestehende Einträge nie ändern, neue nur anhängen und mit einer alten Sicherung testen. */
const MIGRATIONEN=[
  function(db){
    ["uebungen","plaene","studios","geraete","einheiten","lauf","meta"].forEach(function(n){db.createObjectStore(n,{keyPath:"id"});});
    /* geraete: Geräte je Studio (Kabelturm, Dual-Kabelturm …). Jeder Satz kann in "ger" darauf verweisen, die Auswahl dafür folgt später. */
  }
];
export const DB_VERSION=MIGRATIONEN.length;
let verbindung=null,schlange=Promise.resolve();

function oeffnen(){
  if(verbindung)return verbindung;
  verbindung=new Promise(function(ja,nein){
    const r=indexedDB.open(NAME,DB_VERSION);
    r.onupgradeneeded=function(ev){for(let i=ev.oldVersion;i<DB_VERSION;i++)MIGRATIONEN[i](r.result,r.transaction);};
    r.onsuccess=function(){
      const db=r.result;
      db.onversionchange=function(){db.close();verbindung=null;};
      db.onclose=function(){verbindung=null;};
      ja(db);
    };
    r.onerror=function(){nein(r.error);};
    r.onblocked=function(){nein(new Error("Die App ist noch in einem anderen Fenster offen."));};
  });
  verbindung.catch(function(){verbindung=null;});
  return verbindung;
}
/* iOS trennt die Verbindung gelegentlich, wenn die App im Hintergrund war. Dann wird einmal neu verbunden und wiederholt. */
async function transaktion(stores,modus,fn){
  for(let versuch=0;;versuch++){
    try{
      const db=await oeffnen();
      return await new Promise(function(ja,nein){
        const t=db.transaction(stores,modus);
        let aus;
        t.oncomplete=function(){ja(aus&&aus.wert?aus.wert():undefined);};
        t.onabort=function(){nein(t.error||new Error("Schreibvorgang abgebrochen"));};
        /* Wirft fn mittendrin, würde IndexedDB den halben Schreibvorgang trotzdem abschließen. Deshalb ausdrücklich abbrechen. */
        try{aus=fn(t);}catch(e){t.abort();nein(e);}
      });
    }catch(e){
      if(verbindung){const v=verbindung;verbindung=null;v.then(function(d){d.close();},function(){});}
      if(versuch>=1||(e&&e.name==="QuotaExceededError"))throw e;
    }
  }
}
export function schreiben(stores,fn){
  const p=schlange.then(function(){return transaktion(stores,"readwrite",fn);});
  schlange=p.catch(function(){});
  return p;
}
export function allesLesen(){
  const N=["uebungen","plaene","studios","geraete","einheiten","lauf","meta"];
  return schlange.then(function(){return transaktion(N,"readonly",function(t){
    const r={};N.forEach(function(n){r[n]=t.objectStore(n).getAll();});
    return {wert:function(){const o={};N.forEach(function(n){o[n]=r[n].result;});return o;}};
  });});
}
export function ablegen(store,wert){return schreiben([store],function(t){t.objectStore(store).put(wert);});}
/* Ersetzt ganze Bestände in einer einzigen Transaktion: entweder kommt alles an oder nichts ändert sich. */
export function ersetzen(bestaende){
  const N=Object.keys(bestaende);
  return schreiben(N,function(t){N.forEach(function(n){const s=t.objectStore(n);s.clear();bestaende[n].forEach(function(x){s.put(x);});});});
}

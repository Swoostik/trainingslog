/* Oberfläche und Zustand der App. Datenbank: db.js, Sicherung und CSV: daten.js, Katalog: katalog.js. */
import {WT,KINDS,UNIT,STEPS,EQS,EQ_LOCAL,EQ_DEF,VAR_DEF,CATS,CHEV,clone,esc,nf,uid,parseNum,iso,todayISO,dt,dNum,dShort,dFull,daysSince,agoText,norm,hit,clock,sign,plural,fmtSet,fmtSets,zusatz,kuerzen,icon} from "./basis.js";
import {KAT,KATX} from "./katalog.js";
import * as db from "./db.js";
import {sicherungBauen,sicherungPruefen,zaehlen,csvBauen,dateinamen,zusammenfuehren} from "./daten.js";
import {reihen,rekorde,neueRekorde,reihenSchluessel,schluesselTeile,kennzahlen,kennzahl,zeitraum} from "./statistik.js";
import {barChart,lineChart,bindCharts} from "./diagramme.js";

const $=function(s){return document.querySelector(s);};
/* log: abgeschlossene Einheiten. session: laufende Einheit oder eine aus dem Verlauf, die gerade geändert wird (dann mit alt:true). */
let state={view:"start",cur:null,edit:null,scroll:0,session:null,log:[],geraete:[],stamm:{ex:{},plans:[],studios:[]},ui:{},meta:{}};
let auswertung=null;
let version="",inked=null,lastView=null,saveTimer=null,toastTimer=null,sheetRender=false,wartend=null,sperre=null,neuerWorker=null,dauerhaft=null;

/* ---------- Speichern. Jeder Fehler wird laut angezeigt, nie verschluckt. ---------- */
function protokoll(text){
  const l=(state.meta.fehler||[]).slice(-49);
  l.push(new Date().toISOString().slice(0,19)+"Z "+text);state.meta.fehler=l;
  db.ablegen("meta",{id:"fehler",wert:l}).catch(function(){});
}
function warnen(text){const w=$("#warnung");w.textContent=text;w.hidden=!text;}
function sichere(p,was){
  return p.then(function(){warnen("");return true;},function(e){
    warnen("Speichern fehlgeschlagen ("+was+"). Notiere deine Werte und starte die App neu. "+(e&&e.name==="QuotaExceededError"?"Der Speicher des Handys ist voll.":""));
    protokoll("Speichern "+was+": "+(e&&(e.name+" "+e.message)));
    return false;
  });
}
function merke(k,v){state.meta[k]=v;return sichere(db.ablegen("meta",{id:k,wert:v}),"Einstellungen");}
function saveLocal(){sichere(db.ablegen("meta",{id:"ansicht",wert:{view:state.view,cur:state.cur,scroll:state.scroll,ui:clone(state.ui)}}),"Ansicht");}
function laufListe(){return state.session?[Object.assign(clone(state.session),{id:"aktuell",eid:state.session.id})]:[];}
function saveSession(){clearTimeout(saveTimer);saveTimer=null;return sichere(db.ersetzen({lauf:laufListe()}),"Einheit");}
function stammListen(){
  return {uebungen:Object.keys(state.stamm.ex).map(function(id){return Object.assign({id:id},clone(state.stamm.ex[id]));}),
    plaene:state.stamm.plans.map(function(p,i){return Object.assign(clone(p),{pos:i});}),studios:clone(state.stamm.studios),geraete:clone(state.geraete)};
}
function saveStamm(){auswertung=null;return sichere(db.ersetzen(stammListen()),"Übungen und Pläne");}
function uebernehmen(d){
  const ex={};
  d.uebungen.forEach(function(e){const x=clone(e);delete x.id;ex[e.id]=x;});
  state.stamm={ex:ex,plans:clone(d.plaene).sort(function(a,b){return (a.pos||0)-(b.pos||0);}),studios:clone(d.studios)};
  state.geraete=clone(d.geraete);
  state.log=clone(d.einheiten).sort(neuesteZuerst);
  const l=d.lauf&&(Array.isArray(d.lauf)?d.lauf[0]:d.lauf);
  state.session=l?Object.assign(clone(l),{id:l.eid||l.id}):null;
  if(state.session)delete state.session.eid;
}
function neuesteZuerst(a,b){return a.d<b.d?1:a.d>b.d?-1:(b.start||0)-(a.start||0);}
function datenbestand(){
  const s=stammListen();
  return {uebungen:s.uebungen,plaene:s.plaene,studios:s.studios,geraete:s.geraete,einheiten:clone(state.log).reverse(),lauf:laufListe()[0]||null};
}

/* ---------- Stammdaten ---------- */
function vaIn(stamm,ex,vid){const e=stamm.ex[ex];if(!e||!e.variants||!e.variants.length)return null;return e.variants.find(function(v){return v.id===vid;})||e.variants[0];}
function X(id){return state.stamm.ex[id];}
function va(ex,vid){return vaIn(state.stamm,ex,vid)||{id:vid,name:String(vid),eq:"maschine",wt:"",step:1};}
function exName(ex){const e=X(ex);return e?e.name:String(ex);}
function exKind(ex){const e=X(ex);return e?e.kind:"wr";}
function kindOf(ex,vid){const e=X(ex);if(!e)return "wr";const v=vaIn(state.stamm,ex,vid);return (v&&v.k)||e.kind;}
function isLocal(ex,vid){const v=vaIn(state.stamm,ex,vid);return !!(v&&EQ_LOCAL[v.eq]);}
function studio(id){return state.stamm.studios.find(function(s){return s.id===id;})||{id:id,name:"Studio"};}
function curStudio(){return state.session?state.session.st:state.ui.studioId;}
function fmtO(ex,o){return fmtSet(kindOf(ex,o.vid),o.v);}
function fmtOs(ex,sets){return sets.map(function(o){return fmtO(ex,o);}).join(" · ");}
function planById(id){return state.stamm.plans.find(function(p){return p.id===id;});}
function planCodes(p){return [p.code].concat(p.alias||[]);}
function firstActive(e){return e.variants.find(function(v){return !v.aus;})||e.variants[0];}
function cur(){return state.session.items[state.cur];}
function planLastDate(p){const C=planCodes(p),s=state.log.find(function(x){return x.plan===p.id||C.indexOf(x.code)>=0;});return s?s.d:null;}
function sessNums(s){
  let sets=0,vol=0;
  s.items.forEach(function(it){
    it.sets.forEach(function(o){sets++;if(!o.w&&kindOf(it.ex,o.vid)==="wr")vol+=o.v[0]*o.v[1]*(va(it.ex,o.vid).wt==="pro Seite"?2:1);});
  });
  return {sets:sets,vol:vol};
}
function fields(it){
  const kind=kindOf(it.ex,it.vid),v=va(it.ex,it.vid);
  if(kind==="wr")return [{id:"feld-gewicht",lab:"Gewicht in kg",step:v.step,mode:"decimal"},{id:"feld-wdh",lab:"Wiederholungen",step:1,mode:"decimal"}];
  if(kind==="r")return [{id:"feld-wdh",lab:"Wiederholungen",step:v.step||1,mode:"decimal"}];
  if(kind==="s")return [{id:"feld-zeit",lab:"Zeit in Sekunden",step:v.step||5,mode:"numeric"}];
  const z=zusatz(it.ex),F=[{id:"feld-zeit",lab:"Dauer in Minuten",step:v.step||1,mode:"decimal"}];
  if(z.indexOf("km")>=0)F.push({id:"feld-km",lab:"Strecke in km",step:.1,mode:"decimal",opt:true});
  if(z.indexOf("hm")>=0)F.push({id:"feld-hm",lab:"Höhenmeter",step:10,mode:"numeric",opt:true});
  return F;
}

/* ---------- Katalog ---------- */
function eqName(q){const f=EQS.find(function(x){return x[0]===q;});return f?f[1]:"";}
function exText(id){const e=X(id),k=KATX[id];return norm(e.name+" "+e.cat+" "+(k?k[4]:"")+" "+e.variants.map(function(v){return v.name+" "+eqName(v.eq);}).join(" "));}
function katText(k){return norm(k[1]+" "+k[2]+" "+k[4]+" "+k[5].map(function(a){return a[1]+" "+eqName(a[2]);}).join(" "));}
function katSearch(q,onlyNew){return KAT.filter(function(k){return (!onlyNew||!X(k[0]))&&(!q||hit(katText(k),q));});}
function katVar(a){const v={id:a[0],name:a[1],eq:a[2],wt:WT[a[3]]||"",step:a[4]};if(a[5])v.k=a[5];return v;}
function katMissing(id){const k=KATX[id],e=X(id);if(!k)return [];return k[5].filter(function(a){return !e||!e.variants.some(function(v){return v.id===a[0];});});}
function katVarText(k){const n=k[5].map(function(a){return a[1];});return n.length>4?n.slice(0,4).join(" · ")+" · +"+(n.length-4):n.join(" · ");}
function adoptEx(id,vids){
  const k=KATX[id];if(!k)return null;
  let e=X(id);
  if(!e)e=state.stamm.ex[id]={name:k[1],cat:k[2],kind:k[3],variants:[]};
  const want=vids||(e.variants.length?[]:[k[5][0][0]]);
  k[5].forEach(function(a){if(want.indexOf(a[0])>=0&&!e.variants.some(function(v){return v.id===a[0];}))e.variants.push(katVar(a));});
  if(e.aus)delete e.aus;
  return e;
}

/* Werte vom letzten Mal vor dem Datum der Einheit. An Kabelzug, Maschine und Multipresse zuerst aus demselben Studio, sonst aus einem anderen mit Kennzeichen. */
function last(ex,vid,st){
  const S=state.session,bis=S?S.d:"9999";
  let fremd=null;
  for(const s of state.log){
    if(S&&s.id===S.id)continue;
    if(s.d>bis||(S&&S.alt&&s.d===bis&&(s.start||0)>=(S.start||0)))continue;
    const w=[];
    s.items.forEach(function(it){if(it.ex===ex)it.sets.forEach(function(o){if(o.vid===vid)w.push(o);});});
    if(!w.length)continue;
    const r={d:s.d,st:s.st,sets:w.map(function(o){return o.v;}),warm:w.map(function(o){return !!o.w;})};
    if(!isLocal(ex,vid)||s.st===st)return r;
    if(!fremd)fremd=Object.assign(r,{other:true});
  }
  return fremd;
}
/* Beim spontanen Hinzufügen die Variante vorwählen, die zuletzt gemacht wurde, möglichst im selben Studio */
function zuletztVariante(ex){
  const st=state.session.st;let sonst=null;
  for(const s of state.log)for(const it of s.items){
    if(it.ex!==ex||!it.sets.length)continue;
    const v=va(ex,it.sets[it.sets.length-1].vid);
    if(v.aus)continue;
    if(s.st===st)return v.id;
    if(!sonst)sonst=v.id;
  }
  return sonst;
}
/* Strecke und Höhenmeter werden nie vorbelegt: Sie sind Messwerte, ein übernommener Wert vom letzten Mal wäre schlicht falsch. */
function prefill(it,idx){
  const v=vorgabe(it,idx);
  return kindOf(it.ex,it.vid)==="min"&&!(idx<it.sets.length)?v.slice(0,1):v;
}
function vorgabe(it,idx){
  const kind=kindOf(it.ex,it.vid);
  if(idx<it.sets.length&&it.sets[idx].vid===it.vid)return it.sets[idx].v.slice();
  const L=last(it.ex,it.vid,state.session.st),same=it.sets.filter(function(s){return s.vid===it.vid;});
  if(L&&L.other&&same.length)return same[same.length-1].v.slice();
  if(L&&L.sets[idx])return L.sets[idx].slice();
  if(same.length)return same[same.length-1].v.slice();
  if(L&&L.sets.length)return L.sets[L.sets.length-1].slice();
  return kind==="wr"?[10,10]:kind==="r"?[5]:kind==="s"?[30]:[10];
}
function warmVorgabe(it,idx){
  if(idx<it.sets.length)return !!it.sets[idx].w;
  const L=last(it.ex,it.vid,state.session.st);
  return !!(L&&L.warm[idx]);
}
function dauer(s){return s.alt?s.min||0:Math.max(1,Math.round(((s.lastSet||Date.now())-s.start)/60000));}
function stats(s){
  const n=sessNums(s);
  return {sets:n.sets,vol:n.vol,done:s.items.filter(function(it){return it.sets.length;}).length,min:dauer(s)};
}

/* ---------- Sicherungsstand ---------- */
function sicherungsStand(){
  const b=state.meta.sicherung,neu=state.log.some(function(s){return s.ts&&(!b||s.ts>b);});
  if(neu)return {faellig:true,text:"Sicherung fällig"};
  if(!b)return {faellig:false,text:""};
  return {faellig:false,text:"Gesichert "+agoText(daysSince(iso(new Date(b))))};
}

/* ---------- Bausteine ---------- */
function mgIdx(cat){const i=CATS.indexOf(cat);return i<0?8:i;}
function mg(id){const e=X(id);return e?' data-mg="'+mgIdx(e.cat)+'"':"";}
function mgc(cat){return ' data-mg="'+mgIdx(cat)+'"';}
function planMix(p){
  const n={};
  p.items.forEach(function(a){const e=X(a[0]);if(e){const k=mgIdx(e.cat);n[k]=(n[k]||0)+1;}});
  return '<span class="mix" aria-hidden="true">'+Object.keys(n).sort(function(a,b){return a-b;}).map(function(k){return '<i data-mg="'+k+'" data-n="'+Math.min(n[k],9)+'"></i>';}).join("")+"</span>";
}
function bar(back,title,opt){
  opt=opt||{};
  return '<div class="bar"><button class="back" data-a="'+back+'"'+(opt.t?' data-t="'+opt.t+'"':"")+' aria-label="Zurück">'+CHEV+"</button><h1"+(opt.id?' id="'+opt.id+'"':"")+">"+esc(title)+"</h1>"+(opt.clock?'<span class="uhr">Dauer <span data-uhr></span></span>':"")+"</div>";
}
function tabs(a){
  const T=[["start","Training","hantel"],["plans","Pläne","liste"],["lib","Übungen","maschine"],["verlauf","Verlauf","uhr"],["stats","Statistik","balken"]];
  return '<nav class="tabs" aria-label="Bereiche">'+T.map(function(t){
    return '<button class="tab" data-a="tab" data-t="'+t[0]+'"'+(t[0]===a?' aria-current="page"':"")+">"+icon(t[2])+'<span class="tl">'+t[1]+"</span></button>";
  }).join("")+"</nav>";
}
function chip(val,label,on){return '<button class="vchip" data-a="pick" data-v="'+esc(val)+'" aria-pressed="'+(on?"true":"false")+'">'+esc(label)+"</button>";}
function picked(g){const el=document.querySelector('#sheet [data-g="'+g+'"] [aria-pressed="true"]');return el?el.dataset.v:null;}
function segBtn(a,v,label,curV){return '<button data-a="'+a+'" data-v="'+v+'" aria-pressed="'+(v===curV?"true":"false")+'">'+esc(label)+"</button>";}
function libGroups(q){
  const ex=state.stamm.ex,cats=[];
  let ids=Object.keys(ex).filter(function(id){return !ex[id].aus;});
  if(q)ids=ids.filter(function(id){return hit(exText(id),q);});
  ids.forEach(function(id){if(cats.indexOf(ex[id].cat)<0)cats.push(ex[id].cat);});
  cats.sort(function(a,b){const ia=CATS.indexOf(a),ib=CATS.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b,"de");});
  return cats.map(function(c){return {cat:c,list:ids.filter(function(id){return ex[id].cat===c;}).sort(function(a,b){return ex[a].name.localeCompare(ex[b].name,"de");})};});
}
function allCats(){const out=CATS.slice();Object.keys(state.stamm.ex).forEach(function(id){const c=X(id).cat;if(out.indexOf(c)<0)out.push(c);});return out;}

/* ---------- Ansichten: Training ---------- */
const FREI="Frei";
function neuHinweis(){return neuerWorker?'<div class="card pad"><p><b>Neue Version bereit.</b> Deine Daten bleiben erhalten.</p><button class="btn" data-a="update">Jetzt aktualisieren</button></div>':"";}
function vWillkommen(){
  const h='<div class="lead"><div><h1>Trainingslog</h1><p>Deine Daten bleiben auf diesem Gerät.</p></div></div>'+neuHinweis()+
    '<div class="card pad"><p><b>Startdatei oder Sicherung vorhanden?</b> Sie bringt Übungen, Pläne und letzte Werte mit.</p><button class="btn pri" data-a="datei">Datei einspielen</button></div>'+
    '<div class="card pad"><p>Sonst beginnst du leer und holst dir Übungen aus dem Katalog ('+KAT.length+' Übungen).</p><div class="fl"><label for="erstes-studio">Name deines Studios</label><input class="inp" id="erstes-studio" type="text" autocomplete="off"></div><button class="btn" data-a="leer-start">Leer beginnen</button></div>'+
    (installiert()?"":'<p class="fine">Auf dem iPhone zuerst installieren: in Safari „Teilen“, dann „Zum Home-Bildschirm“. Browser und installierte App haben getrennte Speicher.</p>');
  return {hd:"",main:h,ft:""};
}
function vStart(){
  if(!state.stamm.studios.length)return vWillkommen();
  const s=state.session,b=sicherungsStand();
  let h='<div class="lead"><div><h1>Training</h1><p>'+esc(new Date().toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long"}))+'</p></div><button class="rund" data-a="tab" data-t="settings" aria-label="Einstellungen und Sicherung">'+icon("regler")+"</button></div>";
  h+=neuHinweis();
  if(!installiert()&&!state.meta.hinweisWeg)h+='<div class="card pad"><p><b>Noch nicht installiert.</b> In Safari „Teilen“, dann „Zum Home-Bildschirm“. Erfasse Trainings erst in der installierten App, sie hat einen eigenen Speicher.</p><button class="lnk" data-a="hinweis-weg">Hinweis ausblenden</button></div>';
  h+='<button class="row simple two solo" data-a="studio"><span class="tile">'+icon("ort")+'</span><span class="nm">'+esc(studio(curStudio()).name)+'</span><span class="vl">Studio · zum Wechseln antippen</span></button>';
  if(b.faellig)h+='<button class="row simple two solo faellig" data-a="sichern"><span class="tile">'+icon("uhr")+'</span><span class="nm">'+b.text+'</span><span class="vl">Antippen legt eine Kopie außerhalb der App ab</span></button>';
  if(s){
    const n=s.items.reduce(function(a,i){return a+i.sets.length;},0);
    h+='<button class="resume" data-a="resume"><span>'+(s.alt?"Änderung offen: ":"Laufende Einheit ")+esc(s.code)+"<small>"+(s.alt?dFull(s.d):"Dauer <span data-uhr></span>")+" · "+plural(n,"Satz","Sätze")+'</small></span><span aria-hidden="true">Fortsetzen</span></button>';
  }
  const P=state.stamm.plans.filter(function(p){return !p.aus;});
  h+='<h2 class="sec">'+(s?"Anderen Trainingstag starten":"Trainingstag wählen")+"</h2>";
  if(!P.length)h+='<div class="card pad"><p>Noch kein Plan vorhanden.</p><button class="btn" data-a="tab" data-t="plans">Plan anlegen</button></div>';
  P.forEach(function(p){
    const d=planLastDate(p),n=d?daysSince(d):null;
    h+='<button class="plan" data-a="plan" data-id="'+esc(p.id)+'"><span class="code">'+esc(p.code)+'</span><span class="info"><span class="top"><span class="nm">'+esc(p.name)+'</span><span class="chip'+(n!=null&&n>=21?" mark":"")+'">'+(n==null?"neu":agoText(n))+'</span></span><span class="mt">'+plural(p.items.length,"Übung","Übungen")+(d?" · zuletzt "+dShort(d):"")+"</span></span>"+planMix(p)+"</button>";
  });
  h+='<button class="row simple two solo" data-a="plan" data-id=""><span class="tile plus" aria-hidden="true">+</span><span class="nm">Freie Einheit</span><span class="vl">Ohne Plan starten und Übungen unterwegs dazunehmen</span></button>';
  return {hd:"",main:h,ft:tabs("start")};
}
function rowItem(it,i){
  const v=va(it.ex,it.vid),L=last(it.ex,it.vid,state.session.st);
  const st=it.status==="skipped"?"skipped":it.status==="done"?"done":it.sets.length?"run":"open";
  const nr=it.ord?" · Nr. "+it.ord:"",pill=st==="skipped"?"ausgelassen":st==="done"?"fertig"+nr:st==="run"?"läuft"+nr:"offen";
  let line;
  if(it.sets.length)line='<span class="vl today">'+(state.session.alt?"":"heute ")+esc(fmtOs(it.ex,it.sets))+(rekordSaetze(it).length?" "+RK:"")+"</span>";
  else if(st==="skipped")line='<span class="vl">nicht gemacht</span>';
  else line='<span class="vl">'+(L?"zuletzt "+esc(fmtSets(kindOf(it.ex,it.vid),L.sets))+(L.other?" · "+esc(studio(L.st).name):""):"noch keine Werte")+"</span>";
  return '<button class="row '+st+'" data-a="open" data-i="'+i+'"><span class="tile"'+mg(it.ex)+'>'+icon(v.eq)+'</span><span class="nm">'+esc(exName(it.ex))+' <span class="va">'+esc(v.name)+'</span></span><span class="pill">'+pill+"</span>"+line+"</button>";
}
function vSession(){
  const s=state.session;
  const h=(s.items.length?"":'<div class="card pad"><p>Noch keine Übung. Nimm dazu, was du gerade machst.</p></div>')+'<div class="card">'+s.items.map(rowItem).join("")+'<button class="row simple add" data-a="add"><span class="tile plus" aria-hidden="true">+</span><span class="nm">Übung hinzufügen</span></button></div>';
  return {hd:bar("tab",s.code+(s.alt?" · "+dNum(s.d):""),{t:s.alt?"verlauf":"start",clock:!s.alt}),main:h,ft:'<div class="act"><button class="btn pri" data-a="finish">'+(s.alt?"Änderung prüfen":"Einheit abschließen")+"</button></div>"};
}
function vExercise(){
  const s=state.session,it=cur(),e=X(it.ex),kind=kindOf(it.ex,it.vid),v=va(it.ex,it.vid),L=last(it.ex,it.vid,s.st),n=it.sets.length;
  const hd=bar("list",e.name,{clock:!s.alt});
  let h='<p class="meta">'+esc(e.cat)+(v.wt?" · Gewicht "+esc(v.wt):"")+(isLocal(it.ex,it.vid)?" · Gerät in "+esc(studio(s.st).name):"")+"</p>";
  h+='<div class="vars" role="group" aria-label="Variante">'+e.variants.filter(function(x){return !x.aus||x.id===it.vid;}).map(function(x){
    return '<button class="vchip" data-a="var" data-v="'+esc(x.id)+'" aria-pressed="'+(x.id===it.vid?"true":"false")+'">'+esc(x.name)+"</button>";
  }).join("")+'<button class="vchip more" data-a="var-more">+ Variante</button></div>';
  if(it.status==="skipped"){
    h+='<div class="card pad"><p>Heute ausgelassen.</p><button class="btn" data-a="unskip">Doch machen</button></div>';
    return {hd:hd,main:h,ft:'<div class="act"><button class="btn pri" data-a="list">Zur Übungsliste</button></div>'};
  }
  const sel=state.edit!=null?state.edit:n,rows=Math.max(L?L.sets.length:0,n+1),aw='<small class="aw">Aufw.</small>',pr=rekordSaetze(it);
  h+='<div class="sets"><div class="sr head"><span>Satz</span><span>zuletzt'+(L?" · "+dShort(L.d):"")+"</span><span>"+(s.alt?dNum(s.d):"heute")+"</span></div>";
  for(let i=0;i<rows;i++){
    const z=L&&L.sets[i]?esc(fmtSet(kind,L.sets[i]))+(L.warm[i]?" "+aw:""):"";
    if(i===sel)h+='<div class="sr now"><span class="n">'+(i+1)+'</span><span class="z">'+z+'</span><span class="h" id="mirror"></span></div>';
    else if(i<n){
      const o=it.sets[i];
      h+='<div class="srw"><button class="sr saved'+(inked===i?" inked":"")+'" data-a="edit" data-i="'+i+'" aria-label="Satz '+(i+1)+' ändern"><span class="n">'+(i+1)+'</span><span class="z">'+z+'</span><span class="h">'+esc(fmtO(it.ex,o))+(o.w?" "+aw:"")+(pr.indexOf(i)>=0?" "+RK:"")+(o.vid!==it.vid?" <small>"+esc(va(it.ex,o.vid).name)+"</small>":"")+'</span></button><button class="weg" data-a="set-weg" data-i="'+i+'" aria-label="Satz '+(i+1)+' entfernen"><span aria-hidden="true">×</span></button></div>';
    }else h+='<div class="sr"><span class="n">'+(i+1)+'</span><span class="z">'+z+'</span><span class="h"></span></div>';
  }
  h+="</div>";
  if(L&&L.other)h+='<p class="meta">Die Werte von zuletzt stammen aus '+esc(studio(L.st).name)+". Für "+esc(studio(s.st).name)+" gibt es bei dieser Variante noch keine.</p>";
  const d=prefill(it,sel),F=fields(it);
  h+='<div class="ed'+(F.length===2?" two":F.length===3?" two drei":"")+'">'+F.map(function(f,k){
    return '<div class="fld"><label for="'+f.id+'">'+esc(f.lab)+'</label><input class="num" id="'+f.id+'" type="text" inputmode="'+f.mode+'" autocomplete="off"'+(f.opt?' placeholder="–"':"")+' value="'+(d[k]==null?"":esc(ohnePunkt(d[k])))+'"><div class="steps"><button class="st" data-a="step" data-f="'+f.id+'" data-d="-1" aria-label="'+esc(f.lab)+" um "+nf(f.step)+' verringern">−</button><button class="st" data-a="step" data-f="'+f.id+'" data-d="1" aria-label="'+esc(f.lab)+" um "+nf(f.step)+' erhöhen">+</button></div></div>';
  }).join("")+"</div>";
  h+='<div class="unter"><p class="pause" id="pause"></p><label class="chk" for="warm"><input type="checkbox" id="warm"'+(warmVorgabe(it,sel)?" checked":"")+"> Aufwärmsatz</label></div>";
  if(state.edit!=null)h+='<div class="links"><button class="lnk" data-a="del">Satz '+(sel+1)+' löschen</button><button class="lnk" data-a="edit-cancel">Abbrechen</button></div>';
  h+='<div class="notewrap"><label class="sec" for="notiz-uebung">Notiz zur Übung</label><input class="note" id="notiz-uebung" type="text" autocomplete="off" placeholder="z. B. Sitz 4" value="'+esc(it.note)+'"></div>';
  if(!n)h+='<button class="lnk" data-a="skip">Heute auslassen</button>';
  const flip=state.edit==null&&L&&n>0&&n>=L.sets.length;
  const lab="Satz "+(sel+1)+(state.edit!=null?" ändern":" speichern");
  return {hd:hd,main:h,ft:'<div class="act"><button class="btn'+(flip?" pri":"")+'" data-a="done">Übung fertig</button><button class="btn'+(flip?"":" pri")+'" data-a="save">'+lab+"</button></div>"};
}
function vFinish(){
  const s=state.session,x=stats(s);
  let h='<div class="stats"><div><b>'+x.min+"</b><span>Minuten</span></div><div><b>"+x.done+"/"+s.items.length+"</b><span>Übungen</span></div><div><b>"+x.sets+"</b><span>Sätze</span></div><div><b>"+nf(Math.round(x.vol))+"</b><span>kg Volumen</span></div></div>";
  h+='<div class="card">'+s.items.map(function(it){
    const kind=kindOf(it.ex,it.vid),L=last(it.ex,it.vid,s.st);
    let dl="";
    if(rekordSaetze(it).length)dl='<span class="chip mark">Rekord</span>';
    else if(it.sets.length&&kind==="wr"&&L&&!L.other){
      const a=Math.max.apply(null,it.sets.filter(function(o){return o.vid===it.vid;}).map(function(o){return o.v[0];})),b=Math.max.apply(null,L.sets.map(function(q){return q[0];}));
      if(isFinite(a)&&isFinite(b))dl='<span class="chip">'+sign(a-b)+" kg</span>";
    }
    const today=it.sets.length?'<span class="t">'+esc(fmtOs(it.ex,it.sets))+"</span>":'<span class="t none">'+(it.status==="skipped"?"ausgelassen":"nicht gemacht")+"</span>";
    return '<div class="fr"><span class="nm">'+esc(exName(it.ex))+' <span class="va">'+esc(va(it.ex,it.vid).name)+"</span></span>"+dl+today+(L?'<span class="z">zuletzt '+esc(fmtSets(kind,L.sets))+"</span>":"")+"</div>";
  }).join("")+"</div>";
  h+='<div class="notewrap"><label class="sec" for="notiz-einheit">Notiz zur Einheit</label><input class="note" id="notiz-einheit" type="text" autocomplete="off" placeholder="z. B. wenig geschlafen" value="'+esc(s.note||"")+'"></div>';
  h+='<div class="form two gleich"><div class="fl"><label for="einheit-datum">Datum</label><input class="inp" id="einheit-datum" type="date" max="'+todayISO()+'" value="'+esc(s.d)+'"></div><div class="fl"><span class="lab">Studio</span><button class="inp knopf" data-a="studio">'+esc(studio(s.st).name)+"</button></div></div>";
  h+='<p class="fine">Rechts steht ein neuer Rekord oder der Unterschied im höchsten Gewicht zum letzten Mal. Volumen ist Gewicht × Wiederholungen, bei „pro Seite“ doppelt, ohne Aufwärmsätze.</p>';
  h+='<button class="lnk" data-a="discard-ask">'+(s.alt?"Änderungen verwerfen":"Einheit verwerfen")+"</button>";
  return {hd:bar("list","Abschluss",{clock:!s.alt}),main:h,ft:'<div class="act"><button class="btn pri" data-a="end">'+(s.alt?"Änderungen speichern":"Einheit beenden")+"</button></div>"};
}

/* ---------- Ansichten: Verlauf ---------- */
function vVerlauf(){
  const n=state.ui.mehr||30,L=state.log.slice(0,n);
  let h='<div class="lead"><div><h1>Verlauf</h1><p>'+plural(state.log.length,"Einheit","Einheiten")+"</p></div></div>";
  if(!L.length)return {hd:"",main:h+'<div class="card pad"><p>Hier erscheinen deine abgeschlossenen Einheiten. Antippen zeigt sie und lässt dich Werte korrigieren.</p></div>',ft:tabs("verlauf")};
  h+='<div class="card">'+L.map(function(s){
    const k=sessNums(s);
    return '<button class="row simple two" data-a="einheit" data-id="'+esc(s.id)+'"><span class="tile code-s">'+esc(s.code)+'</span><span class="nm">'+dShort(s.d)+' <span class="va">'+dt(s.d).getFullYear()+'</span></span><span class="vl">'+esc(studio(s.st).name)+" · "+plural(k.sets,"Satz","Sätze")+(s.min?" · "+s.min+" min":"")+"</span></button>";
  }).join("")+"</div>";
  if(state.log.length>n)h+='<button class="btn frei" data-a="mehr">Ältere zeigen</button>';
  return {hd:"",main:h,ft:tabs("verlauf")};
}
function vEinheit(){
  const s=state.log.find(function(x){return x.id===state.ui.eid;}),n=sessNums(s);
  let h='<p class="meta">'+esc(studio(s.st).name)+" · "+plural(n.sets,"Satz","Sätze")+" · "+nf(Math.round(n.vol))+" kg Volumen"+(s.min?" · "+s.min+" min":"")+(s.herkunft==="excel"?" · aus der Excel":"")+"</p>";
  h+='<div class="card">'+s.items.map(function(it){
    return '<div class="fr"><span class="nm">'+esc(exName(it.ex))+' <span class="va">'+esc(va(it.ex,it.vid).name)+'</span></span><span class="t'+(it.sets.length?"":" none")+'">'+(it.sets.length?esc(fmtOs(it.ex,it.sets)):"ausgelassen")+"</span>"+(it.note?'<span class="z">'+esc(it.note)+"</span>":"")+"</div>";
  }).join("")+"</div>";
  if(s.note)h+='<div class="card pad"><p>'+esc(s.note)+"</p></div>";
  h+='<button class="lnk" data-a="einheit-del-ask">Einheit löschen</button>';
  return {hd:bar("tab",s.code+" · "+dFull(s.d),{t:"verlauf"}),main:h,ft:'<div class="act"><button class="btn" data-a="einheit-edit">Werte korrigieren</button></div>'};
}

/* ---------- Auswertung und Statistik ---------- */
const RK='<span class="prm">Rekord</span>',diagramm={};
/* Reihen und Rekorde werden einmal gerechnet und verworfen, sobald sich Einheiten oder Stammdaten ändern. */
function werte(){
  if(!auswertung||auswertung.log!==state.log)auswertung={log:state.log,reihen:reihen(state.log,va),rek:{}};
  return auswertung;
}
function rek(k){
  const W=werte(),t=schluesselTeile(k);
  return W.rek[k]||(W.rek[k]=rekorde(W.reihen[k]||[],kindOf(t.ex,t.vid),va(t.ex,t.vid).wt==="pro Seite"));
}
function schluesselZu(ex){return Object.keys(werte().reihen).filter(function(k){return schluesselTeile(k).ex===ex;});}
function schluesselText(k){const t=schluesselTeile(k);return exName(t.ex)+" · "+va(t.ex,t.vid).name+(t.st?" · "+studio(t.st).name:"");}
/* Für Übersichten: zuerst Reihen aus dem aktuellen Studio, dann die mit den meisten Einheiten */
function hauptSchluessel(keys){
  const R=werte().reihen,st=curStudio(),hier=function(k){const s=schluesselTeile(k).st;return !s||s===st?1:0;};
  return keys.slice().sort(function(a,b){return hier(b)-hier(a)||R[b].length-R[a].length;})[0];
}
function rekordSaetze(it){
  const s=state.session;
  if(!s||s.alt)return [];
  return neueRekorde(it.sets,function(vid){return reihenSchluessel(it.ex,va(it.ex,vid),s.st);},function(vid){return kindOf(it.ex,vid);},werte().reihen);
}
function kachel(l,v,d){return '<div class="tile-s"><div class="lb">'+esc(l)+'</div><div class="vv">'+v+'</div><div class="dd">'+esc(d||"")+"</div></div>";}
function vStats(){
  const tab=["verlauf","rekorde"].indexOf(state.ui.statTab)>=0?state.ui.statTab:"einheiten",n=state.log.length;
  let h='<div class="lead"><div><h1>Statistik</h1><p>'+(n?plural(n,"Einheit","Einheiten")+" seit "+dFull(state.log[n-1].d):"Noch keine Einheiten")+"</p></div></div>";
  h+='<div class="seg" role="group" aria-label="Auswertung">'+segBtn("stat-tab","einheiten","Häufigkeit",tab)+segBtn("stat-tab","verlauf","Kurven",tab)+segBtn("stat-tab","rekorde","Rekorde",tab)+"</div>";
  if(!n)h+='<div class="card pad"><p>Sobald du eine Einheit abgeschlossen hast, erscheint hier die Auswertung.</p></div>';
  else h+=tab==="einheiten"?statHaeufigkeit():tab==="verlauf"?statKurve():statRekorde();
  return {hd:"",main:h,ft:tabs("stats")};
}
function statHaeufigkeit(){
  const span=state.ui.statSpan==="m"?"m":"w",heute=todayISO(),wk=zeitraum("w",state.log,heute),b=span==="m"?zeitraum("m",state.log,heute):wk;
  diagramm.bar=b;
  const sum=function(a){return a.reduce(function(x,y){return x+y.v;},0);},tage=Math.max(0,daysSince(state.log[0].d));
  let h='<div class="seg" role="group" aria-label="Zeitraum">'+segBtn("stat-span","w","12 Wochen",span)+segBtn("stat-span","m","12 Monate",span)+"</div>";
  h+='<div class="tiles">'+kachel("Schnitt pro Woche",nf(Math.round(sum(wk)/12*10)/10),"letzte 12 Wochen")+kachel("Letzte 4 Wochen",String(sum(wk.slice(8))),"davor "+sum(wk.slice(4,8)))+kachel("Letzte Einheit",String(tage),tage===1?"Tag her":"Tage her")+"</div>";
  const titel=span==="m"?"Einheiten pro Monat":"Einheiten pro Woche",sub=span==="m"?b[0].tip+" bis "+b[11].tip:"Kalenderwoche "+b[0].lab+" bis "+b[11].lab;
  h+='<div class="chartcard"><h3>'+titel+'</h3><p class="sub">'+esc(sub)+'</p><div class="chart" data-chart="bar">'+barChart(b,titel+", "+sub,span==="m"?"Monat":"Kalenderwoche")+'<div class="tip" hidden><b></b><span></span></div></div><details class="tv"><summary>Als Tabelle zeigen</summary><table class="tb"><thead><tr><th>'+(span==="m"?"Monat":"Woche")+'</th><th class="r">Einheiten</th></tr></thead><tbody>'+b.map(function(x){return "<tr><td>"+esc(x.tip)+'</td><td class="r">'+x.v+"</td></tr>";}).join("")+"</tbody></table></details></div>";
  const P=state.stamm.plans.filter(function(p){return !p.aus;});
  if(P.length)h+='<h2 class="sec">Je Plan</h2><div class="card">'+P.map(function(p){
    const d=planLastDate(p),c=planCodes(p),n=state.log.filter(function(s){return s.d>=wk[0].a&&(s.plan===p.id||c.indexOf(s.code)>=0);}).length;
    return '<div class="hrow"><b>'+esc(p.code)+"</b><span>"+(d?"zuletzt "+dShort(d)+" · "+agoText(daysSince(d)):"noch nie")+" · "+n+" in 12 Wochen</span></div>";
  }).join("")+"</div>";
  return h;
}
/* Auswahl der Kurve in vier Stufen: Studio, Gruppe, Übung, Variante. Jede Stufe bietet nur an, was es darunter gibt.
   Freie Gewichte stehen unter jedem Studio, in dem sie gemacht wurden, die Kurve zählt sie aber über alle Studios. */
function statPfad(){
  const u=state.ui,R=werte().reihen,n=function(k){return R[k].length;},da=curStudio();
  const inStudio=function(st){return Object.keys(R).filter(function(k){return R[k].some(function(e){return e.st===st;});});};
  const zahl={};state.log.forEach(function(s){zahl[s.st]=(zahl[s.st]||0)+1;});
  const studios=Object.keys(zahl).filter(function(st){return inStudio(st).length;}).sort(function(a,b){return zahl[b]-zahl[a];});
  /* Nach einem Studiowechsel gilt wieder das aktuelle Studio, sonst die letzte Wahl */
  let st=u.statBasis===da?u.statSt:da;
  if(studios.indexOf(st)<0)st=studios.indexOf(da)>=0?da:studios[0];
  const keys=inStudio(st),alt=u.statKey?schluesselTeile(u.statKey):{};
  const ex=function(k){return schluesselTeile(k).ex;},summe=function(l){return l.reduce(function(a,k){return a+n(k);},0);};
  const gruppen=allCats().filter(function(c){return keys.some(function(k){return X(ex(k)).cat===c;});});
  const kat=gruppen.indexOf(u.statCat)>=0?u.statCat:gruppen[0];
  const proEx={};keys.forEach(function(k){if(X(ex(k)).cat===kat)(proEx[ex(k)]=proEx[ex(k)]||[]).push(k);});
  const uebungen=Object.keys(proEx).sort(function(a,b){return summe(proEx[b])-summe(proEx[a]);});
  const id=proEx[alt.ex]?alt.ex:uebungen[0],varianten=proEx[id].sort(function(a,b){return n(b)-n(a);});
  const key=varianten.find(function(k){return schluesselTeile(k).vid===alt.vid;})||varianten[0];
  return {st:st,cat:kat,ex:id,key:key,studios:studios,zahl:zahl,gruppen:gruppen,uebungen:uebungen,varianten:varianten};
}
/* Springt von einem Rekord oder einer Übung direkt zu einer Reihe */
function statZiel(k){
  const u=state.ui,t=schluesselTeile(k),e=werte().reihen[k],da=curStudio();
  u.statTab="verlauf";u.statKey=k;u.statCat=X(t.ex).cat;u.statAuf=null;u.statBasis=da;
  u.statSt=t.st||(e.some(function(x){return x.st===da;})?da:e[e.length-1].st);
}
function statBaum(P){
  const auf=state.ui.statAuf,n=function(k){return werte().reihen[k].length;};
  const knopf=function(a,v,l,an,z,kat){return '<button class="vchip" data-a="stat-wahl" data-s="'+a+'" data-v="'+esc(v)+'" aria-pressed="'+(an?"true":"false")+'">'+(kat?'<i class="pkt"'+mgc(v)+' aria-hidden="true"></i>':"")+esc(l)+(z?" <small>"+z+"</small>":"")+"</button>";};
  const name=function(k){return va(P.ex,schluesselTeile(k).vid).name;};
  const Z=[["st","Studio",studio(P.st).name,function(){return P.studios.map(function(s){return knopf("st",s,studio(s).name,s===P.st,P.zahl[s]);});}],
    ["cat","Gruppe",P.cat,function(){return P.gruppen.map(function(c){return knopf("cat",c,c,c===P.cat,0,true);});}],
    ["ex","Übung",exName(P.ex),function(){return P.uebungen.map(function(e){return knopf("ex",e,exName(e),e===P.ex);});}],
    ["key","Variante",name(P.key),function(){return P.varianten.map(function(k){return knopf("key",k,name(k),k===P.key,n(k));});}]];
  return '<div class="card baum" role="group" aria-label="Kurve wählen">'+Z.map(function(z){
    const o=auf===z[0];
    return '<button class="kn" data-a="stat-auf" data-v="'+z[0]+'" aria-expanded="'+(o?"true":"false")+'"><span>'+z[1]+"</span><b>"+esc(z[2])+'</b><em aria-hidden="true">'+(o?"−":"+")+"</em></button>"+(o?'<div class="chips">'+z[3]().join("")+"</div>":"");
  }).join("")+"</div>";
}
function statKurve(){
  const u=state.ui,R=werte().reihen;
  if(!Object.keys(R).length)return '<div class="card pad"><p>Noch keine Sätze zum Auswerten.</p></div>';
  const P=statPfad(),key=P.key,t=schluesselTeile(key),kind=kindOf(t.ex,t.vid),v=va(t.ex,t.vid),ps=v.wt==="pro Seite",defs=kennzahlen(kind,R[key]);
  const def=defs.find(function(d){return d[0]===u.statMetric;})||defs[0],m=def[0],unit=def[3]||UNIT[kind];
  const pts=R[key].map(function(e){return {d:e.d,t:dt(e.d).getTime(),v:kennzahl(kind,m,e.sets,ps),sets:e.sets};}).filter(function(a){return a.v!=null;});
  pts.forEach(function(a){a.vt=nf(a.v)+" "+unit;a.tip=dFull(a.d)+": "+fmtSets(kind,a.sets);});
  diagramm.line=pts;
  let h=statBaum(P);
  h+='<div class="seg" role="group" aria-label="Kennzahl">'+defs.map(function(d){return segBtn("stat-metric",d[0],d[1],m);}).join("")+"</div>";
  if(!pts.length)return h+'<div class="card pad"><p>Für diese Variante gibt es noch keine auswertbaren Sätze.</p></div>';
  let best=pts[0];
  pts.forEach(function(a){if(a.v>best.v)best=a;});
  const lp=pts[pts.length-1],vor=pts.length>1?pts[pts.length-2]:null,val=function(a){return nf(a.v)+" <small>"+unit+"</small>";};
  h+='<div class="tiles">'+kachel("Bestwert",val(best),"am "+dNum(best.d))+kachel("Zuletzt",val(lp),dNum(lp.d)+(vor?" · "+sign(lp.v-vor.v):""))+kachel("Einheiten",String(pts.length),"seit "+dNum(pts[0].d))+"</div>";
  const sub=def[2]+" je Einheit in "+unit+(m==="vol"&&ps?", beide Seiten gezählt":"")+(t.st?" · nur "+studio(t.st).name:P.studios.length>1?" · alle Studios zusammen":"");
  h+='<div class="chartcard"'+mg(t.ex)+"><h3>"+esc(schluesselText(key))+'</h3><p class="sub">'+esc(sub)+"</p>";
  if(pts.length>1)h+='<div class="chart" data-chart="line" tabindex="0" aria-label="'+esc(schluesselText(key)+", "+sub+". Mit den Pfeiltasten durch die Einheiten gehen.")+'">'+lineChart(pts,schluesselText(key)+", "+sub)+'<div class="tip" hidden><b></b><span></span></div></div>';
  else h+='<p class="fine">Für eine Kurve braucht es mindestens zwei Einheiten.</p>';
  return h+'<table class="tb"><thead><tr><th>Datum</th><th>Sätze</th><th class="r">'+esc(def[1])+"</th></tr></thead><tbody>"+pts.slice().reverse().map(function(a){return "<tr><td>"+dFull(a.d)+"</td><td>"+esc(fmtSets(kind,a.sets))+'</td><td class="r">'+nf(a.v)+"</td></tr>";}).join("")+"</tbody></table></div>";
}
function neuRekord(k){const R=rek(k);return !!R.top&&R.schritte.length>1&&daysSince(R.top.d)<=30;}
function statRekorde(){
  const hier=curStudio(),liste=[];
  let neu=0,letzter=null;
  Object.keys(state.stamm.ex).forEach(function(id){
    const ks=schluesselZu(id).filter(function(k){return rek(k).top;});
    if(!ks.length)return;
    ks.forEach(function(k){const R=rek(k);if(neuRekord(k))neu++;if(R.schritte.length>1&&(!letzter||R.top.d>letzter.d))letzter={d:R.top.d,ex:id};});
    const frisch=ks.filter(neuRekord);
    liste.push({id:id,k:hauptSchluessel(frisch.length?frisch:ks),neu:frisch.length>0});
  });
  if(!liste.length)return '<div class="card pad"><p>Noch keine Sätze zum Auswerten.</p></div>';
  let h='<div class="tiles">'+kachel("Neue Rekorde",String(neu),"in 30 Tagen")+kachel("Letzter Rekord",letzter?dNum(letzter.d):"–",letzter?exName(letzter.ex):"")+kachel("Übungen",String(liste.length),"mit Werten")+"</div>";
  allCats().forEach(function(c){
    const L=liste.filter(function(r){return X(r.id).cat===c;}).sort(function(a,b){return exName(a.id).localeCompare(exName(b.id),"de");});
    if(L.length)h+='<h2 class="sec">'+esc(c)+'</h2><div class="card">'+L.map(function(r){
      const t=schluesselTeile(r.k),v=va(t.ex,t.vid),R=rek(r.k);
      return '<button class="row" data-a="rec-open" data-id="'+esc(r.id)+'"><span class="tile"'+mg(r.id)+">"+icon(v.eq)+'</span><span class="nm">'+esc(exName(r.id))+' <span class="va">'+esc(v.name)+"</span></span>"+(r.neu?'<span class="pill mark">neu</span>':"")+'<span class="vl">'+esc(fmtSet(R.kind,R.top.v))+" · "+dFull(R.top.d)+(t.st&&t.st!==hier?" · "+esc(studio(t.st).name):"")+"</span></button>";
    }).join("")+"</div>";
  });
  return h+'<p class="fine">Rekord ist der schwerste Satz: mehr Gewicht, bei gleichem Gewicht mehr Wiederholungen. Bei Kabelzug, Maschine und Multipresse zählt jedes Studio für sich. Antippen zeigt alle Varianten.</p>';
}
function rekordKarte(k){
  const t=schluesselTeile(k),R=rek(k),v=va(t.ex,t.vid),unit=UNIT[R.kind],wann=function(d){return "am "+dFull(d)+" · "+agoText(daysSince(d));};
  const z=function(l,w,d){return '<div class="rec"><span class="lb">'+l+'</span><span class="vv">'+w+'</span><span class="dd">'+d+"</span></div>";};
  let h='<div class="card"><div class="chd"><b>'+esc(v.name)+"</b><span>"+(t.st?esc(studio(t.st).name)+" · ":"")+plural(R.n,"Einheit","Einheiten")+"</span></div>";
  if(!R.top)return h+'<div class="rec"><span class="dd">Noch keine auswertbaren Sätze.</span></div></div>';
  if(R.kind==="wr"){
    h+=z("Schwerster Satz",nf(R.top.v[0])+" <small>kg</small> × "+nf(R.top.v[1]),wann(R.top.d)+(R.erst!==R.top.d?" · Gewicht erstmals am "+dFull(R.erst):""));
    if(R.e1&&R.e1.x>0)h+=z("Geschätzte Maximalkraft",nf(R.e1.x)+" <small>kg</small>","aus "+esc(fmtSet("wr",R.e1.v))+" am "+dFull(R.e1.d));
    if(R.vol)h+=z("Volumen in einer Einheit",nf(R.vol.x)+" <small>kg</small>","am "+dFull(R.vol.d)+(v.wt==="pro Seite"?" · beide Seiten gezählt":""));
  }else{
    const L={r:["Meiste Wiederholungen in einem Satz","Meiste Wiederholungen in einer Einheit"],s:["Längste Zeit","Längste Zeit in einer Einheit"],min:["Längste Dauer","Längste Dauer in einer Einheit"]}[R.kind];
    h+=z(L[0],nf(R.top.v[0])+" <small>"+unit+"</small>",wann(R.top.d));
    if(R.summe.x>R.top.v[0])h+=z(L[1],nf(R.summe.x)+" <small>"+unit+"</small>","am "+dFull(R.summe.d));
    if(R.km)h+=z("Weiteste Strecke in einer Einheit",nf(R.km.x)+" <small>km</small>","am "+dFull(R.km.d));
    if(R.hm)h+=z("Meiste Höhenmeter in einer Einheit",nf(R.hm.x)+" <small>hm</small>","am "+dFull(R.hm.d));
  }
  if(R.schritte.length>1)h+='<details class="tv"><summary>Rekordverlauf, '+R.schritte.length+' Schritte</summary><table class="tb"><thead><tr><th>Datum</th><th class="r">'+(R.kind==="wr"?"Satz":"Wert")+"</th></tr></thead><tbody>"+R.schritte.slice().reverse().map(function(s){return "<tr><td>"+dFull(s.d)+'</td><td class="r">'+esc(fmtSet(R.kind,s.v))+"</td></tr>";}).join("")+"</tbody></table></details>";
  if(R.n>1)h+='<div class="cft"><button class="lnk" data-a="rec-kurve" data-k="'+esc(k)+'">Als Kurve zeigen</button></div>';
  return h+"</div>";
}
function vRekord(){
  const id=state.ui.recEx,R=werte().reihen,st=curStudio(),hier=function(k){const s=schluesselTeile(k).st;return !s||s===st?1:0;},zul=function(k){return R[k][R[k].length-1].d;};
  const keys=schluesselZu(id).sort(function(a,b){return hier(b)-hier(a)||(zul(a)<zul(b)?1:-1);});
  return {hd:bar("tab",exName(id),{t:"stats"}),main:'<p class="meta">'+esc(X(id).cat)+" · Rekorde je Variante</p>"+keys.map(rekordKarte).join("")+'<p class="fine">Geschätzte Maximalkraft nach Epley: Gewicht × (1 + Wiederholungen ÷ 30). Aufwärmsätze zählen nicht.</p>',ft:tabs("stats")};
}

/* ---------- Einstellungen, Sicherung, Diagnose ---------- */
function installiert(){return navigator.standalone===true||matchMedia("(display-mode:standalone)").matches;}
function vSettings(){
  const m=window.setModus(),b=sicherungsStand(),z=zaehlen(datenbestand());
  const s=function(v,l){return '<button data-a="modus" data-v="'+v+'" aria-pressed="'+(m===v?"true":"false")+'">'+l+"</button>";};
  const hr=function(a,c){return '<div class="hrow"><b>'+a+"</b><span>"+c+"</span></div>";};
  let h='<h2 class="sec">Darstellung</h2><div class="seg" role="group" aria-label="Darstellung">'+s("auto","Wie iPhone")+s("hell","Hell")+s("dunkel","Dunkel")+"</div>";
  h+='<h2 class="sec">Sicherung</h2><div class="card pad"><p><b>'+(b.text||"Noch nichts zu sichern")+'</b></p><p>Legt zwei Dateien ab: die vollständige Sicherung für die Wiederherstellung und saetze.csv für Excel und Power BI. Wähle einen privaten Ort, die Notizen stehen mit drin.</p><button class="btn pri" data-a="sichern">Jetzt sichern</button><button class="btn" data-a="datei">Sicherung einspielen</button></div>';
  h+='<h2 class="sec">Diagnose</h2><div class="card">'+hr("Version",esc(version||"unbekannt"))+hr("Installiert",installiert()?"ja":"nein, läuft im Browser")+hr("Ohne Netz bereit",navigator.serviceWorker&&navigator.serviceWorker.controller?"ja":"noch nicht")+hr("Dauerhafter Speicher",dauerhaft==null?"unbekannt":dauerhaft?"gewährt":"nicht gewährt")+
    hr("Bestand",z.uebungen+" Übungen, "+z.plaene+" Pläne, "+z.einheiten+" Einheiten, "+z.saetze+" Sätze")+hr("Fehlerprotokoll",plural((state.meta.fehler||[]).length,"Eintrag","Einträge"))+"</div>";
  if((state.meta.fehler||[]).length)h+='<button class="lnk" data-a="fehler">Fehlerprotokoll ansehen</button>';
  return {hd:bar("tab","Einstellungen",{t:"start"}),main:h,ft:""};
}
function sicherungsDateien(){
  const d=datenbestand(),n=dateinamen();
  return [new File([JSON.stringify(sicherungBauen(d,version))],n.json,{type:"application/json"}),new File([csvBauen(d)],n.csv,{type:"text/csv"})];
}
/* Muss direkt aus einem Tipp heraus laufen, sonst verweigert das iPhone den Teilen-Dialog. Deshalb steht hier vor share() kein await. */
function sichern(){
  const stand=Date.now();
  let files;
  try{files=sicherungsDateien();}catch(e){warnen("Die Sicherung konnte nicht erstellt werden.");protokoll("Sicherung: "+e.message);return;}
  const fertig=function(){merke("sicherung",stand).then(function(){closeSheet();render();toast("Gesichert.");});};
  if(navigator.canShare&&navigator.canShare({files:files})){
    navigator.share({files:files}).then(fertig,function(e){
      if(e.name==="AbortError"){toast("Sicherung abgebrochen.");return;}
      protokoll("Teilen: "+e.name+" "+e.message);herunterladen(files);fertig();
    });
  }else{herunterladen(files);fertig();}
}
function herunterladen(files){
  files.forEach(function(f){
    const a=document.createElement("a"),u=URL.createObjectURL(f);
    a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(u);},60000);
  });
}
function dateiGelesen(text){
  let o=null;
  try{o=JSON.parse(text);}catch(_){}
  const p=sicherungPruefen(o);
  if(!p.ok){openSheet("<h2>Datei nicht verwendbar</h2><p>Es wurde nichts verändert.</p><div class=\"card\">"+p.fehler.map(function(f){return '<div class="hrow">'+esc(f)+"</div>";}).join("")+'</div><div class="act"><button class="btn" data-a="sheet-close">Schließen</button></div>');return;}
  wartend=o.daten;
  const z=p.zahlen,leer=!state.stamm.studios.length,b=sicherungsStand();
  const inhalt=z.uebungen+" Übungen, "+z.plaene+" Pläne, "+z.einheiten+" Einheiten mit "+z.saetze+" Sätzen"+(z.letzte?", letzte vom "+dFull(z.letzte):"")+".";
  if(leer){openSheet("<h2>Datei einspielen?</h2><p>"+inhalt+'</p><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button><button class="btn pri" data-a="einspielen">Einspielen</button></div>');return;}
  const m=zusammenfuehren(datenbestand(),o.daten);
  openSheet("<h2>Datei einspielen?</h2><p>"+inhalt+'</p><div class="card pad"><p><b>Ergänzen:</b> '+(m.neu.einheiten?plural(m.neu.einheiten,"Einheit kommt","Einheiten kommen")+" dazu":"Es fehlt keine Einheit")+'. Alles, was du in der App erfasst oder geändert hast, bleibt.</p><button class="btn pri" data-a="ergaenzen">Ergänzen</button></div>'+
    '<div class="card pad"><p><b>Ersetzen:</b> Der ganze Bestand der App wird überschrieben'+(state.session?", auch die laufende Einheit":"")+"."+(b.faellig?" Achtung: Dein jetziger Stand ist noch nicht gesichert.":"")+'</p><button class="btn" data-a="einspielen">Ersetzen</button></div><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button></div>');
}
function ergaenzen(){
  const d=wartend;wartend=null;if(!d)return;
  const m=zusammenfuehren(datenbestand(),d),p=sicherungPruefen(sicherungBauen(m.daten,version));
  if(!p.ok){openSheet('<h2>Ergänzen nicht möglich</h2><p>Es wurde nichts verändert. '+esc(p.fehler[0])+'</p><div class="act"><button class="btn" data-a="sheet-close">Schließen</button></div>');return;}
  const n=m.daten;
  sichere(db.ersetzen({uebungen:n.uebungen,plaene:n.plaene,studios:n.studios,geraete:n.geraete,einheiten:n.einheiten}),"Ergänzen").then(function(ok){
    if(!ok)return;
    const lauf=state.session;
    uebernehmen(Object.assign({},n,{lauf:null}));state.session=lauf;
    closeSheet();render();toast(plural(m.neu.einheiten,"Einheit","Einheiten")+" ergänzt.");
  });
}
function einspielen(){
  const d=wartend;wartend=null;if(!d)return;
  const l=d.lauf?[Object.assign({},d.lauf,{id:"aktuell",eid:d.lauf.eid||d.lauf.id})]:[];
  sichere(db.ersetzen({uebungen:d.uebungen,plaene:d.plaene,studios:d.studios,geraete:d.geraete,einheiten:d.einheiten,lauf:l}),"Einspielen").then(function(ok){
    if(!ok)return;
    uebernehmen({uebungen:d.uebungen,plaene:d.plaene,studios:d.studios,geraete:d.geraete,einheiten:d.einheiten,lauf:l});
    const e=state.log[0];
    state.ui={studioId:e&&!studio(e.st).aus?e.st:state.stamm.studios.find(function(s){return !s.aus;}).id};
    state.cur=null;state.edit=null;closeSheet();go("start");toast("Eingespielt.");dauerhaftAnfragen();
  });
}
function dauerhaftAnfragen(){
  if(!navigator.storage||!navigator.storage.persist)return;
  navigator.storage.persisted().then(function(p){return p||navigator.storage.persist();}).then(function(p){dauerhaft=p;if(state.view==="settings")render();},function(){});
}
/* Bildschirm an, solange eine Einheit läuft und die App sichtbar ist */
function wachhalten(){
  const soll=!!(state.session&&!state.session.alt)&&document.visibilityState==="visible";
  if(!navigator.wakeLock)return;
  if(soll&&!sperre){sperre="angefragt";navigator.wakeLock.request("screen").then(function(w){sperre=w;w.addEventListener("release",function(){sperre=null;});wachhalten();},function(){sperre=null;});}
  else if(!soll&&sperre&&sperre!=="angefragt"){const w=sperre;sperre=null;w.release().catch(function(){});}
}

/* ---------- Ansichten: Pläne ---------- */
function vPlans(){
  const zeile=function(p){return '<button class="row simple two" data-a="'+(p.aus?"plan-back":"plan-edit")+'" data-id="'+esc(p.id)+'"><span class="tile code-s">'+esc(p.code)+'</span><span class="nm">'+esc(p.name)+'</span><span class="vl">'+(p.aus?"Antippen holt den Plan zurück":plural(p.items.length,"Übung","Übungen"))+"</span></button>";};
  const alt=state.stamm.plans.filter(function(p){return p.aus;});
  let h='<div class="lead"><div><h1>Pläne</h1><p>Trainingstage aus deinen Übungen zusammenstellen</p></div></div>';
  h+='<div class="card">'+state.stamm.plans.filter(function(p){return !p.aus;}).map(zeile).join("")+'<button class="row simple add" data-a="plan-new"><span class="tile plus" aria-hidden="true">+</span><span class="nm">Neuen Plan anlegen</span></button></div>';
  if(alt.length)h+='<h2 class="sec">Archiviert</h2><div class="card">'+alt.map(zeile).join("")+"</div>";
  return {hd:"",main:h,ft:tabs("plans")};
}
function vPlanEdit(){
  const p=planById(state.ui.planId);
  let h='<div class="form two"><div class="fl"><label for="plan-code">Kürzel</label><input class="inp" id="plan-code" type="text" maxlength="5" autocomplete="off" value="'+esc(p.code)+'"></div><div class="fl"><label for="plan-name">Name</label><input class="inp" id="plan-name" type="text" autocomplete="off" value="'+esc(p.name)+'"></div></div>';
  h+='<h2 class="sec">Übungen in Trainingsreihenfolge</h2><div class="card">'+p.items.map(function(a,i){
    const e=X(a[0]),v=va(a[0],a[1]),more=e.variants.filter(function(x){return !x.aus;}).length>1||katMissing(a[0]).length>0;
    const mid=more?'<button class="mid" data-a="pi-var" data-i="'+i+'" aria-label="Variante für '+esc(e.name)+' wählen"><span class="nm">'+esc(e.name)+'</span><span class="va">'+esc(v.name)+" · ändern</span></button>":'<span class="mid"><span class="nm">'+esc(e.name)+'</span><span class="va">'+esc(v.name)+"</span></span>";
    return '<div class="prow"><span class="tile"'+mg(a[0])+'>'+icon(v.eq)+"</span>"+mid+'<span class="ctl"><button class="ib" data-a="pi-up" data-i="'+i+'" aria-label="'+esc(e.name)+' nach oben"'+(i===0?" disabled":"")+'>↑</button><button class="ib" data-a="pi-down" data-i="'+i+'" aria-label="'+esc(e.name)+' nach unten"'+(i===p.items.length-1?" disabled":"")+'>↓</button><button class="ib" data-a="pi-del" data-i="'+i+'" aria-label="'+esc(e.name)+' aus dem Plan entfernen">×</button></span></div>';
  }).join("")+'<button class="row simple add" data-a="pi-add"><span class="tile plus" aria-hidden="true">+</span><span class="nm">Übung hinzufügen</span></button></div>';
  h+='<button class="lnk" data-a="plan-del-ask">Plan archivieren</button>';
  return {hd:bar("tab",p.code,{t:"plans",id:"pe-title"}),main:h,ft:'<div class="act"><button class="btn" data-a="tab" data-t="plans">Fertig</button><button class="btn pri" data-a="plan" data-id="'+p.id+'">Training starten</button></div>'};
}
function planNewSheet(){
  openSheet('<h2>Neuer Plan</h2><div class="form"><div class="fl"><label for="np-code">Kürzel, höchstens 5 Zeichen</label><input class="inp" id="np-code" type="text" maxlength="5" autocomplete="off" placeholder="z. B. OK3"></div><div class="fl"><label for="np-name">Name</label><input class="inp" id="np-name" type="text" autocomplete="off" placeholder="z. B. Oberkörper 3"></div></div><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button><button class="btn pri" data-a="plan-create">Anlegen</button></div>');
}
function planVarSheet(i){
  const p=planById(state.ui.planId),a=p.items[i],e=X(a[0]),miss=katMissing(a[0]);
  let h="<h2>"+esc(e.name)+"</h2><p>Variante für diesen Plan</p>"+'<div class="card">'+e.variants.filter(function(v){return !v.aus||v.id===a[1];}).map(function(v){
    return '<button class="row simple" data-a="pi-var-set" data-i="'+i+'" data-v="'+esc(v.id)+'"><span class="tile"'+mg(a[0])+'>'+icon(v.eq)+'</span><span class="nm">'+esc(v.name)+(v.id===a[1]?' <span class="va">gewählt</span>':"")+"</span></button>";
  }).join("")+"</div>";
  if(miss.length)h+='<h3 class="sec">Weitere aus dem Katalog</h3><div class="card">'+miss.map(function(m){
    return '<button class="row simple" data-a="pi-var-set" data-i="'+i+'" data-v="'+esc(m[0])+'" data-kat="1"><span class="tile"'+mg(a[0])+'>'+icon(m[2])+'</span><span class="nm">'+esc(m[1])+"</span></button>";
  }).join("")+"</div>";
  openSheet(h+'<div class="act"><button class="btn" data-a="sheet-close">Schließen</button></div>');
}
function pickRows(ctx){
  const u=state.ui,q=(u.pickQ||"").trim(),have={};
  if(ctx==="plan")planById(u.planId).items.forEach(function(a){have[a[0]]=1;});
  else state.session.items.forEach(function(i){have[i.ex]=1;});
  const tag=ctx==="plan"?"im Plan":"in dieser Einheit",kat=katSearch(q,true);
  let h="",n=0;
  libGroups(q).forEach(function(g){
    h+='<h3 class="sec">'+esc(g.cat)+'</h3><div class="card">'+g.list.map(function(id){
      const e=X(id);n++;
      return '<button class="row simple" data-a="pick-ex" data-ex="'+esc(id)+'"'+(have[id]?" disabled":"")+'><span class="tile"'+mg(id)+'>'+icon(firstActive(e).eq)+'</span><span class="nm">'+esc(e.name)+(have[id]?' <span class="va">'+tag+"</span>":"")+"</span></button>";
    }).join("")+"</div>";
  });
  if(!q)return h+'<p class="fine">Die Suche findet auch '+kat.length+" weitere Übungen aus dem Katalog.</p>";
  if(kat.length)h+='<h3 class="sec">Aus dem Katalog</h3><div class="card">'+kat.map(function(k){
    return '<button class="row simple two" data-a="pick-kat" data-ex="'+esc(k[0])+'"><span class="tile"'+mgc(k[2])+'>'+icon(k[5][0][2])+'</span><span class="nm">'+esc(k[1])+'</span><span class="vl">'+esc(k[2]+" · "+katVarText(k))+"</span></button>";
  }).join("")+"</div>";
  if(!n&&!kat.length)h+='<p class="fine">Nichts gefunden. Unter „Übungen“ kannst du eine eigene Übung anlegen.</p>';
  return h;
}
function pickSheet(ctx){
  state.ui.pickCtx=ctx;state.ui.pickQ="";
  openSheet("<h2>Übung hinzufügen</h2>"+(ctx==="plan"?"<p>Antippen fügt die Übung ans Ende des Plans an.</p>":"")+'<input class="inp" id="pick-q" type="search" autocomplete="off" placeholder="Übung, Gerät oder Griff suchen" aria-label="Übung suchen"><div id="pick-list" class="plist">'+pickRows(ctx)+'</div><div class="act"><button class="btn pri" data-a="sheet-close">'+(ctx==="plan"?"Fertig":"Schließen")+"</button></div>");
  if(ctx==="plan")sheetRender=true;
}

/* ---------- Ansichten: Übungen ---------- */
function exRow(id){
  const e=X(id),vs=e.variants.filter(function(v){return !v.aus;});
  return '<button class="row simple two" data-a="ex-open" data-id="'+esc(id)+'"><span class="tile"'+mg(id)+'>'+icon((vs[0]||e.variants[0]).eq)+'</span><span class="nm">'+esc(e.name)+'</span><span class="vl">'+esc(vs.map(function(v){return v.name;}).join(" · ")||"keine aktive Variante")+"</span></button>";
}
function katRow(k){
  const mine=!!X(k[0]);
  return '<button class="row simple two" data-a="'+(mine?"ex-open":"kat-open")+'" data-id="'+esc(k[0])+'"><span class="tile"'+mgc(k[2])+'>'+icon(k[5][0][2])+'</span><span class="nm">'+esc(k[1])+(mine?' <span class="va">in deiner Sammlung</span>':"")+'</span><span class="vl">'+esc(katVarText(k))+"</span></button>";
}
function libList(){
  const u=state.ui,q=(u.libQ||"").trim(),ex=state.stamm.ex;
  let h="";
  if(q){
    const own=[].concat.apply([],libGroups(q).map(function(g){return g.list;})),kat=katSearch(q,true);
    if(own.length)h+='<h2 class="sec">Deine Sammlung</h2><div class="card">'+own.map(exRow).join("")+"</div>";
    if(kat.length)h+='<h2 class="sec">Katalog</h2><div class="card">'+kat.map(katRow).join("")+"</div>";
    if(!own.length&&!kat.length)h+='<div class="card pad"><p>Nichts gefunden.</p><button class="btn" data-a="ex-new">Eigene Übung anlegen</button></div>';
    return h;
  }
  if(u.libTab==="kat"){
    allCats().forEach(function(c){
      const list=KAT.filter(function(k){return k[2]===c;});
      if(list.length)h+='<h2 class="sec">'+esc(c)+'</h2><div class="card">'+list.map(katRow).join("")+"</div>";
    });
    return h+'<p class="fine">Der Katalog ist eine eigene Zusammenstellung gängiger Studio-Übungen. Was fehlt, legst du unter „Meine Sammlung“ selbst an.</p>';
  }
  h+='<button class="row simple add solo" data-a="ex-new"><span class="tile plus" aria-hidden="true">+</span><span class="nm">Eigene Übung anlegen</span></button>';
  libGroups().forEach(function(g){h+='<h2 class="sec">'+esc(g.cat)+'</h2><div class="card">'+g.list.map(exRow).join("")+"</div>";});
  const hidden=Object.keys(ex).filter(function(id){return ex[id].aus;});
  if(hidden.length)h+='<h2 class="sec">Ausgeblendet</h2><div class="card">'+hidden.map(exRow).join("")+"</div>";
  return h;
}
function katVarRow(k,a){
  return '<button class="row simple two" data-a="kat-add" data-v="'+esc(a[0])+'"><span class="tile"'+mgc(k[2])+'>'+icon(a[2])+'</span><span class="nm">'+esc(a[1])+'</span><span class="vl">'+esc(varLineK(a[5]||k[3],katVar(a)))+"</span></button>";
}
function vKat(){
  const k=KATX[state.ui.katId];
  let h='<p class="meta">'+esc(k[2])+" · "+KINDS[k[3]]+(k[4]?" · auch: "+esc(k[4]):"")+"</p>";
  h+='<h2 class="sec">Varianten · antippen übernimmt die Übung mit dieser Variante</h2><div class="card">'+k[5].map(function(a){return katVarRow(k,a);}).join("")+"</div>";
  h+='<p class="fine">Gewichtstyp und Schrittweite sind Vorschläge. Nach dem Übernehmen lassen sie sich ändern.</p>';
  return {hd:bar("tab",k[1],{t:"lib"}),main:h,ft:'<div class="act"><button class="btn pri" data-a="kat-all">Mit allen Varianten übernehmen</button></div>'};
}
function vLib(){
  const u=state.ui,ex=state.stamm.ex,all=Object.keys(ex),hidden=all.filter(function(id){return ex[id].aus;}),tab=u.libTab==="kat"?"kat":"mine";
  let h='<div class="lead"><div><h1>Übungen</h1><p>'+(all.length-hidden.length)+" in deiner Sammlung · "+KAT.length+' im Katalog</p></div></div>';
  h+='<input class="inp" id="lib-q" type="search" autocomplete="off" placeholder="Übung, Gerät oder Griff suchen" aria-label="Übungen durchsuchen" value="'+esc(u.libQ||"")+'">';
  h+='<div class="seg" role="group" aria-label="Ansicht">'+segBtn("lib-tab","mine","Meine Sammlung",tab)+segBtn("lib-tab","kat","Katalog",tab)+"</div>";
  h+='<div id="lib-list" class="plist">'+libList()+"</div>";
  return {hd:"",main:h,ft:tabs("lib")};
}
function varLineK(kind,v){const st="Schritt "+nf(v.step)+" "+UNIT[kind];return kind==="wr"?"Gewicht "+(v.wt||"gesamt")+" · "+st:st;}
function varLine(e,v){return varLineK(v.k||e.kind,v);}
function varSheet(vid,opt){
  const e=X(state.ui.exId),old=vid?e.variants.find(function(x){return x.id===vid;}):null;
  opt=opt||{};
  const kind=old?(old.k||e.kind):(opt.kind||e.kind);
  const v=old||{name:opt.name||"",eq:EQ_DEF[kind],wt:kind==="wr"?"gesamt":"",step:kind==="wr"?2.5:STEPS[kind][0]};
  let h="<h2>"+(vid?"Variante ändern":"Neue Variante")+'</h2><div class="form">';
  h+='<div class="fl"><label for="var-name">Name, zum Beispiel Griff, Aufsatz oder Fußstand</label><input class="inp" id="var-name" type="text" autocomplete="off" value="'+esc(v.name)+'"></div>';
  if(!vid)h+='<div class="fl"><span class="lab">Was wird erfasst? Das lässt sich später nicht mehr ändern.</span><div class="chips" data-g="vkind">'+Object.keys(KINDS).map(function(k){return chip(k,KINDS[k],k===kind);}).join("")+"</div></div>";
  h+='<div class="fl"><span class="lab">Gerät</span><div class="chips" data-g="eq">'+EQS.map(function(q){return chip(q[0],q[1],v.eq===q[0]);}).join("")+'</div><p class="fine">Kabelzug, Maschine und Multipresse zählen je Studio: Vorbelegt wird dort zuerst mit Werten aus dem Studio, in dem du gerade bist.</p></div>';
  if(kind==="wr")h+='<div class="fl"><span class="lab">Das eingetragene Gewicht gilt</span><div class="chips" data-g="wt">'+chip("gesamt","gesamt",v.wt!=="pro Seite")+chip("pro Seite","pro Seite",v.wt==="pro Seite")+"</div></div>";
  h+='<div class="fl"><label for="var-step">Schrittweite der Plus- und Minus-Tasten in '+UNIT[kind]+'</label><div class="chips">'+STEPS[kind].map(function(n){return '<button class="vchip" data-a="preset" data-v="'+n+'">'+nf(n)+"</button>";}).join("")+'</div><input class="inp" id="var-step" type="text" inputmode="decimal" autocomplete="off" value="'+esc(nf(v.step))+'"></div>';
  if(vid)h+='<label class="chk" for="var-aus"><input type="checkbox" id="var-aus"'+(v.aus?" checked":"")+"> Variante ausblenden</label>";
  h+='</div><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button><button class="btn pri" data-a="var-save" data-v="'+esc(vid||"")+'">Speichern</button></div>';
  openSheet(h);
}
function varMoreSheet(){
  const it=cur(),e=X(it.ex),miss=katMissing(it.ex),hid=e.variants.filter(function(v){return v.aus&&v.id!==it.vid;});
  let h="<h2>Weitere Varianten</h2><p>"+esc(e.name)+" · antippen wählt die Variante für die nächsten Sätze</p>";
  if(hid.length)h+='<h3 class="sec">Ausgeblendet</h3><div class="card">'+hid.map(function(v){
    return '<button class="row simple" data-a="var-pick" data-v="'+esc(v.id)+'"><span class="tile"'+mg(it.ex)+'>'+icon(v.eq)+'</span><span class="nm">'+esc(v.name)+"</span></button>";
  }).join("")+"</div>";
  if(miss.length)h+='<h3 class="sec">Aus dem Katalog</h3><div class="card">'+miss.map(function(a){
    return '<button class="row simple" data-a="var-pick" data-v="'+esc(a[0])+'" data-kat="1"><span class="tile"'+mg(it.ex)+'>'+icon(a[2])+'</span><span class="nm">'+esc(a[1])+"</span></button>";
  }).join("")+"</div>";
  h+='<button class="row simple add solo" data-a="var-own"><span class="tile plus" aria-hidden="true">+</span><span class="nm">Eigene Variante anlegen</span></button>';
  openSheet(h+'<div class="act"><button class="btn" data-a="sheet-close">Schließen</button></div>');
}
function exSheet(id){
  const e=id?X(id):{name:"",cat:"Brust",kind:"wr"};
  let h="<h2>"+(id?"Übung ändern":"Neue Übung")+'</h2><div class="form">';
  h+='<div class="fl"><label for="ex-name">Name</label><input class="inp" id="ex-name" type="text" autocomplete="off" value="'+esc(e.name)+'"></div>';
  h+='<div class="fl"><span class="lab">Kategorie</span><div class="chips" data-g="cat">'+allCats().map(function(c){return chip(c,c,c===e.cat);}).join("")+"</div></div>";
  if(!id)h+='<div class="fl"><span class="lab">Was wird erfasst? Das lässt sich später nicht mehr ändern.</span><div class="chips" data-g="kind">'+Object.keys(KINDS).map(function(k){return chip(k,KINDS[k],k==="wr");}).join("")+"</div></div>";
  h+='</div><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button><button class="btn pri" data-a="ex-save" data-id="'+esc(id||"")+'">'+(id?"Speichern":"Anlegen")+"</button></div>";
  openSheet(h);
}
function vExDetail(){
  const id=state.ui.exId,e=X(id),miss=katMissing(id);
  let h='<p class="meta">'+esc(e.cat)+" · "+KINDS[e.kind]+(e.aus?" · ausgeblendet":"")+"</p>";
  h+='<h2 class="sec">Deine Varianten</h2><div class="card">'+e.variants.map(function(v){
    return '<button class="row simple two" data-a="var-edit" data-v="'+esc(v.id)+'"><span class="tile"'+mg(id)+'>'+icon(v.eq)+'</span><span class="nm">'+esc(v.name)+(v.aus?' <span class="va">ausgeblendet</span>':"")+'</span><span class="vl">'+esc(varLine(e,v))+"</span></button>";
  }).join("")+'<button class="row simple add" data-a="var-new"><span class="tile plus" aria-hidden="true">+</span><span class="nm">Eigene Variante anlegen</span></button></div>';
  if(miss.length)h+='<h2 class="sec">Weitere aus dem Katalog · antippen übernimmt</h2><div class="card">'+miss.map(function(a){return katVarRow(KATX[id],a);}).join("")+"</div>";
  h+='<div class="links col"><button class="lnk" data-a="ex-rek">Rekorde dieser Übung</button><button class="lnk" data-a="ex-kurve">Verlauf dieser Übung</button><button class="lnk" data-a="ex-edit">Name und Kategorie ändern</button><button class="lnk" data-a="ex-toggle">'+(e.aus?"Übung wieder einblenden":"Übung ausblenden")+"</button></div>";
  return {hd:bar("tab",e.name,{t:"lib"}),main:h,ft:tabs("lib")};
}

/* ---------- Darstellung ---------- */
const VIEWS={start:vStart,session:vSession,exercise:vExercise,finish:vFinish,plans:vPlans,planEdit:vPlanEdit,lib:vLib,exDetail:vExDetail,kat:vKat,verlauf:vVerlauf,einheit:vEinheit,stats:vStats,rekord:vRekord,settings:vSettings};
function render(){
  const s=state.session;
  if(!VIEWS[state.view]||!state.stamm.studios.length)state.view="start";
  if((state.view==="session"||state.view==="exercise"||state.view==="finish")&&!s)state.view="start";
  if(state.view==="exercise"&&!s.items[state.cur])state.view="session";
  if(state.view==="planEdit"&&!planById(state.ui.planId))state.view="plans";
  if(state.view==="exDetail"&&!X(state.ui.exId))state.view="lib";
  if(state.view==="einheit"&&!state.log.some(function(x){return x.id===state.ui.eid;}))state.view="verlauf";
  if(state.view==="rekord"&&(!X(state.ui.recEx)||!schluesselZu(state.ui.recEx).length))state.view="stats";
  if(state.view==="kat"){
    if(X(state.ui.katId)){state.ui.exId=state.ui.katId;state.view="exDetail";}
    else if(!KATX[state.ui.katId])state.view="lib";
  }
  const v=VIEWS[state.view](),R=document.documentElement;
  $("#hd").innerHTML=v.hd;$("#main").innerHTML=v.main;$("#ft").innerHTML=v.ft;
  R.setAttribute("data-view",state.view);
  if(state.view==="exercise")R.setAttribute("data-mg",String(mgIdx(X(cur().ex).cat)));else R.removeAttribute("data-mg");
  if(state.view!==lastView){$("#main").scrollTop=state.view==="session"?(state.scroll||0):0;lastView=state.view;}
  updateMirror();tick();wachhalten();
  if(state.view==="stats")bindCharts(diagramm);
}
function tick(){
  const s=state.session,now=Date.now();
  document.querySelectorAll("[data-uhr]").forEach(function(el){el.textContent=s&&!s.alt?clock(now-s.start):"";});
  const p=$("#pause");
  if(p)p.textContent=s&&s.lastSet?"Pause seit dem letzten Satz "+clock(now-s.lastSet):"";
}
function openSheet(html){const el=$("#sheet");el.innerHTML='<div class="sh" role="dialog" aria-modal="true">'+html+"</div>";el.hidden=false;sheetRender=false;}
function closeSheet(){
  const el=$("#sheet"),again=sheetRender;
  el.hidden=true;el.innerHTML="";sheetRender=false;
  if(again)render();
}
function confirmSheet(title,text,yes,act,extra){
  openSheet("<h2>"+esc(title)+"</h2><p>"+esc(text)+'</p><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button><button class="btn pri" data-a="'+act+'"'+(extra||"")+">"+esc(yes)+"</button></div>");
}
function studioSheet(){
  const here=curStudio();
  let h="<h2>Studio</h2><p>An Kabelzug, Maschine und Multipresse gelten die letzten Werte je Studio. Freie Gewichte zählen überall gleich.</p>";
  h+='<div class="card">'+state.stamm.studios.filter(function(s){return !s.aus||s.id===here;}).map(function(s){
    return '<button class="row simple" data-a="studio-set" data-id="'+esc(s.id)+'"><span class="tile">'+icon("ort")+'</span><span class="nm">'+esc(s.name)+(s.id===here?' <span class="va">gewählt</span>':"")+"</span></button>";
  }).join("")+"</div>";
  h+='<div class="fl"><label for="st-name">Neues Studio</label><input class="inp" id="st-name" type="text" autocomplete="off" placeholder="z. B. Name und Stadtteil"></div>';
  h+='<button class="lnk" data-a="studio-edit">Studios umbenennen</button>';
  openSheet(h+'<div class="act"><button class="btn" data-a="sheet-close">Schließen</button><button class="btn pri" data-a="studio-new">Anlegen und wählen</button></div>');
}
function studioEditSheet(){
  openSheet('<h2>Studios umbenennen</h2><div class="form">'+state.stamm.studios.map(function(s,i){
    return '<div class="fl"><label for="stn-'+i+'">Studio '+(i+1)+'</label><input class="inp" id="stn-'+i+'" type="text" autocomplete="off" value="'+esc(s.name)+'"></div>';
  }).join("")+'</div><div class="act"><button class="btn" data-a="sheet-close">Abbrechen</button><button class="btn pri" data-a="studio-save">Speichern</button></div>');
}
/* Eingabefelder ohne Tausenderpunkt, sonst wird aus 1.000 beim Einlesen 1 */
function ohnePunkt(n){return nf(n).replace(/\./g,"");}
function step(fid,dir){
  const el=$("#"+fid),f=fields(cur()).find(function(x){return x.id===fid;});
  let n=parseNum(el.value);
  /* Leeres Zusatzfeld: die Tasten beginnen beim Wert vom letzten Mal */
  if(n==null&&f.opt){const it=cur(),L=last(it.ex,it.vid,state.session.st),w=L&&L.sets[0][fid==="feld-km"?1:2];if(w){el.value=ohnePunkt(w);updateMirror();return;}}
  if(n==null)n=0;
  el.value=ohnePunkt(Math.max(0,Math.round((n+dir*f.step)*100)/100));
  updateMirror();
}
/* null: leer oder keine Zahl. Leere Zusatzfelder sind erlaubt, unlesbare Eingaben nie, damit nichts stillschweigend verloren geht. */
function readDraft(it){
  let ok=true;
  const w=fields(it).map(function(f){const t=$("#"+f.id).value,n=parseNum(t);if(n==null&&!(f.opt&&!t.trim()))ok=false;return n;});
  return ok?(kindOf(it.ex,it.vid)==="min"?kuerzen(w):w):null;
}
function saveVariant(vid){
  const e=X(state.ui.exId),name=$("#var-name").value.trim(),stepV=parseNum($("#var-step").value),ausEl=$("#var-aus"),aus=!!(ausEl&&ausEl.checked);
  let v=vid?e.variants.find(function(x){return x.id===vid;}):null;
  const kind=v?(v.k||e.kind):(picked("vkind")||e.kind);
  if(!name){toast("Bitte einen Namen eintragen.");return;}
  if(!stepV){toast("Die Schrittweite muss größer als 0 sein.");return;}
  if(e.variants.some(function(x){return x.id!==vid&&x.name.toLowerCase()===name.toLowerCase();})){toast("Diese Variante gibt es schon.");return;}
  if(aus&&!e.variants.some(function(x){return x.id!==vid&&!x.aus;})){toast("Mindestens eine Variante bleibt sichtbar.");return;}
  if(!v){v={id:uid("v")};if(kind!==e.kind)v.k=kind;e.variants.push(v);}
  v.name=name;v.eq=picked("eq")||EQ_DEF[kind];v.step=stepV;
  v.wt=kind==="wr"?(picked("wt")||"gesamt"):"";
  if(aus)v.aus=true;else delete v.aus;
  if(state.ui.varPick&&state.view==="exercise"&&state.session){cur().vid=v.id;saveSession();}
  state.ui.varPick=false;
  saveStamm();closeSheet();render();toast("Variante gespeichert.");
}
function saveExercise(id){
  const name=$("#ex-name").value.trim(),cat=picked("cat")||"Brust";
  if(!name){toast("Bitte einen Namen eintragen.");return;}
  if(Object.keys(state.stamm.ex).some(function(k){return k!==id&&X(k).name.toLowerCase()===name.toLowerCase();})){toast("Diese Übung gibt es schon.");return;}
  if(id){const e=X(id);e.name=name;e.cat=cat;saveStamm();closeSheet();render();return;}
  const kind=picked("kind")||"wr",nid=uid("x");
  state.stamm.ex[nid]={name:name,cat:cat,kind:kind,variants:[{id:uid("v"),name:VAR_DEF[kind],eq:EQ_DEF[kind],wt:kind==="wr"?"gesamt":"",step:kind==="wr"?2.5:STEPS[kind][0]}]};
  state.ui.exId=nid;saveStamm();closeSheet();go("exDetail");
  toast("Übung angelegt. Varianten und Schrittweite lassen sich jetzt anpassen.");
}
function go(view){if(entfernt){entfernt=null;$("#toast").classList.remove("on","mit");}state.view=view;saveLocal();render();}
function toast(msg,zurueck){
  const t=$("#toast");t.textContent=msg;t.classList.add("on");t.classList.toggle("mit",!!zurueck);entfernt=null;
  if(zurueck){const b=document.createElement("button");b.dataset.a="zurueck";b.textContent="Rückgängig";t.appendChild(b);}
  clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.classList.remove("on","mit");},zurueck?6000:2200);
}
function setStudio(id){
  if(!state.session||!state.session.alt)state.ui.studioId=id;
  if(state.session){state.session.st=id;saveSession();}
  saveLocal();
}

/* ---------- Aktionen ---------- */
function startPlan(id){
  /* Ohne Plan beginnt eine freie Einheit: leer, Übungen kommen während des Trainings dazu. */
  const p=id?planById(id):{id:null,code:FREI,items:[]};if(!p)return;
  state.session={id:uid(),d:todayISO(),plan:p.id,code:p.code,st:state.ui.studioId,start:Date.now(),lastSet:null,note:"",items:p.items.map(function(a){return {ex:a[0],vid:a[1],status:"open",sets:[],note:"",ord:null};})};
  state.cur=null;state.edit=null;state.scroll=0;saveSession();go("session");
  if(!id)pickSheet("session");
}
function updateMirror(){
  const m=$("#mirror");if(!m)return;
  const it=cur(),v=readDraft(it);
  m.textContent=!v?"…":fmtSet(kindOf(it.ex,it.vid),v);
}
function saveSet(){
  const it=cur(),v=readDraft(it),s=state.session,warm=$("#warm").checked;
  if(!v){toast("Bitte in jedes Feld eine Zahl eintragen.");return;}
  const kind=kindOf(it.ex,it.vid);
  if(v[kind==="wr"?1:0]===0){toast(kind==="wr"||kind==="r"?"Ein Satz braucht mindestens eine Wiederholung.":"Die Zeit muss größer als 0 sein.");return;}
  let nr;const neu=state.edit==null;
  if(!neu){
    const o=it.sets[state.edit];o.v=v;o.vid=it.vid;if(warm)o.w=true;else delete o.w;nr=state.edit+1;state.edit=null;
  }else{
    const o={id:uid(),v:v,vid:it.vid,ger:null};
    if(warm)o.w=true;
    if(!s.alt){o.t=Date.now();s.lastSet=o.t;}
    it.sets.push(o);
    if(it.ord==null)it.ord=s.items.reduce(function(m,x){return Math.max(m,x.ord||0);},0)+1;
    if(it.status==="skipped")it.status="open";
    nr=it.sets.length;
  }
  inked=nr-1;
  const pr=rekordSaetze(it).indexOf(nr-1)>=0,txt=fmtSet(kind,v);
  saveSession().then(function(ok){if(ok)toast(pr?"Neuer Rekord: "+txt:"Satz "+nr+(neu?" gespeichert.":" geändert."));});
  render();inked=null;
}
/* Entfernen wirkt sofort und lässt sich ein paar Sekunden lang zurücknehmen, das ist im Training schneller als eine Rückfrage. */
let entfernt=null;
function satzWeg(i){
  const it=cur(),o=it.sets[i];if(!o)return;
  const w={sid:state.session.id,cur:state.cur,ex:it.ex,i:i,o:o,ord:it.ord,status:it.status};
  it.sets.splice(i,1);state.edit=null;
  if(!it.sets.length){it.ord=null;it.status="open";}
  saveSession().then(function(ok){if(ok){toast("Satz "+(i+1)+" entfernt.",true);entfernt=w;}});
  render();
}
function schliessen(view){state.session=null;state.cur=null;state.edit=null;go(view);}
function endSession(){
  const s=state.session,x=stats(s),alt=!!s.alt;
  if(!x.sets){
    if(alt){toast("Ohne Sätze lässt sich die Einheit nicht speichern. Lösche sie im Verlauf.");return;}
    state.session=null;saveSession();schliessen("start");toast("Leere Einheit beendet.");return;
  }
  const rec={id:s.id,d:s.d,start:s.start,ende:alt?s.ende:(s.lastSet||Date.now()),ts:Date.now(),plan:s.plan,code:s.code,st:s.st,min:x.min,note:s.note||"",herkunft:s.herkunft||"app",
    items:s.items.filter(function(it){return it.sets.length||it.status==="skipped";}).map(function(it){return {ex:it.ex,vid:it.vid,ord:it.ord,status:it.sets.length?"done":"skipped",note:it.note||"",sets:clone(it.sets)};})};
  /* Einheit ablegen und laufende Einheit leeren in einer Transaktion: Es gibt keinen Moment, in dem sie fehlt oder doppelt ist. */
  sichere(db.schreiben(["einheiten","lauf"],function(t){t.objectStore("einheiten").put(rec);t.objectStore("lauf").clear();}),"Einheit abschließen").then(function(ok){
    if(!ok)return;
    state.log=state.log.filter(function(q){return q.id!==rec.id;}).concat([rec]).sort(neuesteZuerst);
    state.ui.eid=rec.id;
    schliessen(alt?"einheit":"start");
    if(alt){toast("Änderungen gespeichert.");return;}
    openSheet("<h2>Einheit gespeichert</h2><p>"+plural(x.sets,"Satz","Sätze")+" in "+x.min+' Minuten. Leg jetzt noch eine Kopie außerhalb der App ab.</p><div class="act"><button class="btn" data-a="sheet-close">Später</button><button class="btn pri" data-a="sichern">Jetzt sichern</button></div>');
  });
}
const AKTION={
  "tab":function(b,u){state.edit=null;if(b.dataset.t!=="lib")u.libQ="";go(b.dataset.t);},
  "datei":function(){const f=$("#datei");f.value="";f.click();},
  "einspielen":einspielen,
  "leer-start":function(b,u){
    const n=$("#erstes-studio").value.trim();if(!n){toast("Bitte einen Namen eintragen.");return;}
    const s={id:uid(),name:n};state.stamm.studios.push(s);u.studioId=s.id;saveStamm();dauerhaftAnfragen();go("lib");
  },
  "hinweis-weg":function(){merke("hinweisWeg",true);render();},
  "update":function(){if(neuerWorker)neuerWorker.postMessage("aktualisieren");},
  "modus":function(b){window.setModus(b.dataset.v);render();},
  "sichern":sichern,
  "fehler":function(){openSheet('<h2>Fehlerprotokoll</h2><textarea class="ta" readonly rows="12" aria-label="Fehlerprotokoll">'+esc((state.meta.fehler||[]).join("\n"))+'</textarea><div class="act"><button class="btn" data-a="sheet-close">Schließen</button></div>');},
  "mehr":function(b,u){u.mehr=(u.mehr||30)+50;render();},
  "einheit":function(b,u){u.eid=b.dataset.id;go("einheit");},
  "einheit-edit":function(b,u){
    if(state.session){toast("Bitte zuerst die laufende Einheit abschließen.");return;}
    state.session=Object.assign(clone(state.log.find(function(x){return x.id===u.eid;})),{alt:true});
    state.cur=null;state.edit=null;state.scroll=0;saveSession();go("session");
  },
  "einheit-del-ask":function(){confirmSheet("Einheit löschen?","Alle Sätze dieser Einheit werden endgültig gelöscht. In älteren Sicherungen bleiben sie enthalten.","Löschen","einheit-del");},
  "einheit-del":function(b,u){
    const id=u.eid;closeSheet();
    if(state.session&&state.session.id===id){toast("Bitte zuerst die Änderung abschließen.");return;}
    sichere(db.schreiben(["einheiten"],function(t){t.objectStore("einheiten").delete(id);}),"Löschen").then(function(ok){if(!ok)return;state.log=state.log.filter(function(x){return x.id!==id;});go("verlauf");toast("Einheit gelöscht.");});
  },
  "plan":function(b){
    const s=state.session;
    if(s&&(s.alt||s.items.some(function(i){return i.sets.length;})))confirmSheet(s.alt?"Offene Änderung verwerfen?":"Laufende Einheit verwerfen?",s.alt?"Die Änderung an "+s.code+" vom "+dFull(s.d)+" ist noch nicht gespeichert. Die Einheit selbst bleibt, wie sie war.":"Die Einheit "+s.code+" ist noch offen. Wenn du einen anderen Plan startest, gehen ihre Sätze verloren.","Neu starten","plan-force",' data-id="'+esc(b.dataset.id)+'"');
    else startPlan(b.dataset.id);
  },
  "plan-force":function(b){closeSheet();startPlan(b.dataset.id);},
  "resume":function(){go("session");},
  "list":function(){state.edit=null;go("session");},
  "open":function(b){state.scroll=$("#main").scrollTop;state.cur=+b.dataset.i;state.edit=null;go("exercise");},
  "var":function(b){cur().vid=b.dataset.v;saveSession();render();},
  "step":function(b){step(b.dataset.f,+b.dataset.d);},
  "save":saveSet,
  "edit":function(b){state.edit=+b.dataset.i;cur().vid=cur().sets[state.edit].vid;render();},
  "edit-cancel":function(){state.edit=null;render();},
  "del":function(){satzWeg(state.edit);},
  "set-weg":function(b){satzWeg(+b.dataset.i);},
  "zurueck":function(){
    const w=entfernt;entfernt=null;$("#toast").classList.remove("on","mit");
    if(!w||!state.session||state.session.id!==w.sid)return;
    const it=state.session.items[w.cur];if(!it||it.ex!==w.ex)return;
    it.sets.splice(w.i,0,w.o);it.ord=w.ord;it.status=w.status;state.edit=null;
    saveSession().then(function(ok){if(ok)toast("Satz ist wieder da.");});render();
  },
  "done":function(){const it=cur();if(it.sets.length)it.status="done";state.edit=null;saveSession();go("session");},
  "skip":function(){cur().status="skipped";saveSession();go("session");},
  "unskip":function(){cur().status="open";saveSession();render();},
  "add":function(){pickSheet("session");},
  "pick-kat":function(b,u){if(!adoptEx(b.dataset.ex))return;saveStamm();AKTION["pick-ex"](b,u);},
  "pick-ex":function(b,u){
    const id=b.dataset.ex,e=X(id);
    if(u.pickCtx==="plan"){
      planById(u.planId).items.push([id,firstActive(e).id]);saveStamm();
      const el=$("#pick-list");if(el)el.innerHTML=pickRows("plan");
      sheetRender=true;toast(e.name+" hinzugefügt.");return;
    }
    closeSheet();
    state.session.items.push({ex:id,vid:zuletztVariante(id)||firstActive(e).id,status:"open",sets:[],note:"",ord:null});
    state.scroll=$("#main").scrollTop;state.cur=state.session.items.length-1;state.edit=null;saveSession();go("exercise");
  },
  "var-more":varMoreSheet,
  "var-pick":function(b){
    const it=cur(),vid=b.dataset.v;
    if(b.dataset.kat)adoptEx(it.ex,[vid]);
    else{const w=X(it.ex).variants.find(function(x){return x.id===vid;});if(w)delete w.aus;}
    saveStamm();it.vid=vid;saveSession();closeSheet();render();
  },
  "var-own":function(b,u){u.exId=cur().ex;u.varPick=true;varSheet("");},
  "studio":studioSheet,
  "studio-set":function(b){setStudio(b.dataset.id);closeSheet();render();},
  "studio-new":function(){
    const name=$("#st-name").value.trim();
    if(!name){toast("Bitte einen Namen eintragen.");return;}
    if(state.stamm.studios.some(function(x){return x.name.toLowerCase()===name.toLowerCase();})){toast("Dieses Studio gibt es schon.");return;}
    const st={id:uid(),name:name};
    state.stamm.studios.push(st);saveStamm();setStudio(st.id);closeSheet();render();toast("Studio angelegt und gewählt.");
  },
  "studio-edit":studioEditSheet,
  "studio-save":function(){
    const names=state.stamm.studios.map(function(_,i){return $("#stn-"+i).value.trim();});
    if(names.some(function(n){return !n;})){toast("Jedes Studio braucht einen Namen.");return;}
    if(new Set(names.map(function(n){return n.toLowerCase();})).size!==names.length){toast("Jeder Name darf nur einmal vorkommen.");return;}
    state.stamm.studios.forEach(function(x,i){x.name=names[i];});
    saveStamm();closeSheet();render();toast("Gespeichert.");
  },
  "finish":function(){go("finish");},
  "end":endSession,
  "discard-ask":function(){if(state.session.alt)confirmSheet("Änderungen verwerfen?","Die Einheit bleibt, wie sie vorher war.","Verwerfen","discard");else confirmSheet("Einheit verwerfen?","Alle Sätze dieser Einheit werden gelöscht.","Verwerfen","discard");},
  "discard":function(){const alt=state.session.alt;closeSheet();state.session=null;saveSession();schliessen(alt?"verlauf":"start");toast("Verworfen.");},
  "sheet-close":function(){wartend=null;closeSheet();},
  "plan-new":planNewSheet,
  "plan-create":function(b,u){
    const code=$("#np-code").value.trim(),name=$("#np-name").value.trim();
    if(!code){toast("Bitte ein Kürzel eintragen.");return;}
    if(code===FREI||state.stamm.plans.some(function(p){return planCodes(p).indexOf(code)>=0;})){toast("Dieses Kürzel gibt es schon, vielleicht im Archiv.");return;}
    const p={id:uid(),code:code,name:name||code,items:[]};
    state.stamm.plans.push(p);u.planId=p.id;saveStamm();closeSheet();go("planEdit");
  },
  "plan-edit":function(b,u){u.planId=b.dataset.id;go("planEdit");},
  "pi-var":function(b){planVarSheet(+b.dataset.i);},
  "pi-var-set":function(b,u){const item=planById(u.planId).items[+b.dataset.i];if(b.dataset.kat)adoptEx(item[0],[b.dataset.v]);item[1]=b.dataset.v;saveStamm();closeSheet();render();},
  "pi-up":function(b,u){tausche(u,+b.dataset.i,-1);},
  "pi-down":function(b,u){tausche(u,+b.dataset.i,1);},
  "pi-del":function(b,u){planById(u.planId).items.splice(+b.dataset.i,1);saveStamm();render();},
  "pi-add":function(){pickSheet("plan");},
  "plan-del-ask":function(){confirmSheet("Plan archivieren?","Der Plan verschwindet aus der Auswahl und lässt sich unter „Pläne“ zurückholen. Erfasste Einheiten bleiben erhalten.","Archivieren","plan-del");},
  "plan-del":function(b,u){closeSheet();planById(u.planId).aus=true;saveStamm();go("plans");toast("Plan archiviert.");},
  "plan-back":function(b){delete planById(b.dataset.id).aus;saveStamm();render();toast("Plan ist wieder aktiv.");},
  "ex-new":function(){exSheet("");},
  "ex-open":function(b,u){u.exId=b.dataset.id;go("exDetail");},
  "ex-edit":function(b,u){exSheet(u.exId);},
  "ex-save":function(b){saveExercise(b.dataset.id);},
  "ex-rek":function(b,u){if(!schluesselZu(u.exId).length){toast("Zu dieser Übung gibt es noch keine Einheiten.");return;}u.recEx=u.exId;go("rekord");},
  "ex-kurve":function(b,u){const k=schluesselZu(u.exId);if(!k.length){toast("Zu dieser Übung gibt es noch keine Einheiten.");return;}statZiel(hauptSchluessel(k));go("stats");},
  "stat-tab":function(b,u){u.statTab=b.dataset.v;saveLocal();render();},
  "stat-auf":function(b,u){u.statAuf=u.statAuf===b.dataset.v?null:b.dataset.v;render();},
  "stat-wahl":function(b,u){
    const P=statPfad(),a=b.dataset.s,v=b.dataset.v;
    u.statSt=P.st;u.statCat=P.cat;u.statKey=P.key;u.statBasis=curStudio();
    if(a==="st"){u.statSt=v;u.statAuf="cat";}
    else if(a==="cat"){u.statCat=v;u.statAuf="ex";}
    else if(a==="ex"){if(v!==P.ex)u.statKey=v+"/";u.statAuf=statPfad().varianten.length>1?"key":null;}
    else{u.statKey=v;u.statAuf=null;}
    saveLocal();render();
  },
  "stat-span":function(b,u){u.statSpan=b.dataset.v;saveLocal();render();},
  "stat-metric":function(b,u){u.statMetric=b.dataset.v;saveLocal();render();},
  "rec-open":function(b,u){u.recEx=b.dataset.id;go("rekord");},
  "rec-kurve":function(b,u){statZiel(b.dataset.k);go("stats");},
  "ergaenzen":ergaenzen,
  "ex-toggle":function(b,u){const e=X(u.exId);if(e.aus)delete e.aus;else e.aus=true;saveStamm();render();toast(e.aus?"Ausgeblendet. In Plänen und im Verlauf bleibt die Übung erhalten.":"Wieder eingeblendet.");},
  "var-new":function(b,u){u.varPick=false;varSheet("");},
  "var-edit":function(b,u){u.varPick=false;varSheet(b.dataset.v);},
  "var-save":function(b){saveVariant(b.dataset.v);},
  "lib-tab":function(b,u){u.libTab=b.dataset.v;saveLocal();render();},
  "kat-open":function(b,u){u.katId=b.dataset.id;go("kat");},
  "kat-add":function(b,u){
    const kat=state.view==="kat",id=kat?u.katId:u.exId;
    if(!adoptEx(id,[b.dataset.v]))return;
    saveStamm();u.exId=id;if(kat)go("exDetail");else render();toast("In deine Sammlung übernommen.");
  },
  "kat-all":function(b,u){adoptEx(u.katId,KATX[u.katId][5].map(function(x){return x[0];}));saveStamm();u.exId=u.katId;go("exDetail");toast("Mit allen Varianten übernommen.");},
  "pick":function(b){
    b.parentNode.querySelectorAll("[aria-pressed]").forEach(function(x){x.setAttribute("aria-pressed",x===b?"true":"false");});
    if(b.parentNode.dataset.g==="vkind")varSheet("",{kind:b.dataset.v,name:$("#var-name").value});
  },
  "preset":function(b){$("#var-step").value=nf(+b.dataset.v);}
};
function tausche(u,i,r){const L=planById(u.planId).items,j=i+r;if(j<0||j>=L.length)return;const t=L[i];L[i]=L[j];L[j]=t;saveStamm();render();}

document.addEventListener("click",function(ev){
  if(ev.target.id==="sheet"){AKTION["sheet-close"]();return;}
  const b=ev.target.closest("[data-a]");
  if(!b||b.disabled||!Object.hasOwn(AKTION,b.dataset.a))return;
  AKTION[b.dataset.a](b,state.ui);
});
document.addEventListener("input",function(ev){
  const t=ev.target;
  const spaeter=function(){clearTimeout(saveTimer);saveTimer=setTimeout(saveSession,400);};
  if(t.id==="lib-q"){state.ui.libQ=t.value;$("#lib-list").innerHTML=libList();}
  else if(t.id==="pick-q"){state.ui.pickQ=t.value;$("#pick-list").innerHTML=pickRows(state.ui.pickCtx);}
  else if(t.classList.contains("num"))updateMirror();
  else if(t.id==="notiz-uebung"){cur().note=t.value;spaeter();}
  else if(t.id==="notiz-einheit"){state.session.note=t.value;spaeter();}
});
document.addEventListener("change",function(ev){
  const t=ev.target,u=state.ui;
  if(t.id==="datei"&&t.files[0]){t.files[0].text().then(dateiGelesen,function(e){protokoll("Datei lesen: "+e.message);toast("Die Datei lässt sich nicht lesen.");});}
  else if(t.id==="einheit-datum"){if(t.value&&t.value<=todayISO()){state.session.d=t.value;saveSession();render();}else t.value=state.session.d;}
  else if(t.id==="plan-code"||t.id==="plan-name"){
    const p=planById(u.planId);if(!p)return;
    if(t.id==="plan-code"){
      const c=t.value.trim();
      if(!c||c===p.code){t.value=p.code;return;}
      if(c===FREI||state.stamm.plans.some(function(x){return x!==p&&planCodes(x).indexOf(c)>=0;})){toast("Dieses Kürzel gibt es schon.");t.value=p.code;return;}
      p.alias=(p.alias||[]).filter(function(x){return x!==c;}).concat([p.code]);p.code=c;$("#pe-title").textContent=c;
    }else{p.name=t.value.trim()||p.code;t.value=p.name;}
    saveStamm();
  }
});
document.addEventListener("focusin",function(ev){const t=ev.target;if(t.classList&&t.classList.contains("num"))setTimeout(function(){try{t.select();}catch(_){}},0);});
document.addEventListener("keydown",function(ev){
  const t=ev.target;
  if(ev.key==="Enter"&&t.classList&&t.classList.contains("num")){ev.preventDefault();t.blur();saveSet();}
  else if(ev.key==="Enter"&&t.tagName==="INPUT")t.blur();
  if(ev.key==="Escape"&&!$("#sheet").hidden)AKTION["sheet-close"]();
});
/* Das Handy darf die App im Hintergrund jederzeit beenden: offene Notizen vorher wegschreiben. */
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden"){if(saveTimer)saveSession();}else if(state.view==="start")render();else{tick();wachhalten();}});
window.addEventListener("pagehide",function(){if(saveTimer)saveSession();});
window.addEventListener("error",function(ev){protokoll("Fehler: "+ev.message+" ("+String(ev.filename||"").split("/").pop()+":"+ev.lineno+")");});
window.addEventListener("unhandledrejection",function(ev){protokoll("Fehler: "+(ev.reason&&ev.reason.message||ev.reason));});

/* ---------- Offline-Betrieb und Updates: eine neue Version wird erst nach Zustimmung aktiv. ---------- */
function offlineEinrichten(){
  if(!("serviceWorker" in navigator))return;
  const hatte=!!navigator.serviceWorker.controller;
  let neu=false;
  const frage=function(w){const k=new MessageChannel();k.port1.onmessage=function(e){version=e.data;if(state.view==="settings")render();};w.postMessage("version",[k.port2]);};
  navigator.serviceWorker.addEventListener("controllerchange",function(){if(hatte&&!neu){neu=true;location.reload();}else if(navigator.serviceWorker.controller)frage(navigator.serviceWorker.controller);});
  if(hatte)frage(navigator.serviceWorker.controller);
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(function(r){
    const melden=function(w){if(!navigator.serviceWorker.controller)return;neuerWorker=w;if(state.view==="start"&&$("#sheet").hidden)render();};
    if(r.waiting)melden(r.waiting);
    r.addEventListener("updatefound",function(){const w=r.installing;w.addEventListener("statechange",function(){if(w.state==="installed")melden(w);});});
  },function(e){protokoll("Offline-Einrichtung: "+e.message);});
}

db.allesLesen().then(function(d){
  d.meta.forEach(function(m){state.meta[m.id]=m.wert;});
  uebernehmen(d);
  const a=state.meta.ansicht;
  if(a){state.view=a.view;state.cur=a.cur;state.scroll=a.scroll||0;state.ui=a.ui||{};}
  if(state.stamm.studios.length&&!state.stamm.studios.some(function(s){return s.id===state.ui.studioId;}))state.ui.studioId=state.stamm.studios[0].id;
  render();setInterval(tick,1000);
  if(state.stamm.studios.length)dauerhaftAnfragen();
  offlineEinrichten();
},function(e){
  warnen("Die Datenbank lässt sich nicht öffnen. Schließe andere Fenster der App und starte sie neu. ("+(e&&e.name)+": "+(e&&e.message)+")");
});

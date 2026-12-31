/* Konstanten und kleine Helfer ohne Zustand */
const WT={g:"gesamt",s:"pro Seite"};
const KINDS={wr:"Gewicht × Wiederholungen",r:"nur Wiederholungen",s:"Zeit in Sekunden",min:"Dauer in Minuten"};
const UNIT={wr:"kg",r:"Wdh.",s:"s",min:"min"};
const STEPS={wr:[1,1.25,2,2.5,5,10],r:[1],s:[1,5,10],min:[1,5]};
const EQS=[["hantel","Kurzhantel"],["lang","Langhantel"],["kabel","Kabelzug"],["maschine","Maschine"],["multi","Multipresse"],["kettle","Kettlebell"],["koerper","Körpergewicht"],["zeit","Zeit"],["cardio","Cardio"]];
const EQ_LOCAL={kabel:1,maschine:1,multi:1};
const EQ_DEF={wr:"maschine",r:"koerper",s:"zeit",min:"cardio"};
const VAR_DEF={wr:"Maschine",r:"Körpergewicht",s:"Zeit",min:"Gerät"};
const CATS=["Brust","Rücken","Schulter","Bizeps","Trizeps","Beine","Core","Cardio"];
const WD=["So.","Mo.","Di.","Mi.","Do.","Fr.","Sa."];
const ICON={
 hantel:'<path d="M3.5 9.5v5M6.5 7v10M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
 lang:'<path d="M1.5 12h21M6 6.5v11M18 6.5v11"/>',
 multi:'<path d="M5 3v18M19 3v18M5 11h14M9.5 8.5v5M14.5 8.5v5"/>',
 kettle:'<path d="M9 9.2V7.5a3 3 0 0 1 6 0v1.7"/><circle cx="12" cy="14.8" r="5.7"/>',
 ort:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
 kabel:'<circle cx="12" cy="4.5" r="2"/><path d="M12 6.5v4.5M12 11l-5.5 7.5h11z"/>',
 maschine:'<rect x="6.5" y="5" width="11" height="15" rx="1.5"/><path d="M6.5 9h11M6.5 13h11M6.5 17h11M12 2.5V5M17.5 13h3"/>',
 koerper:'<circle cx="12" cy="5" r="2.3"/><path d="M12 8v7.5M6.5 11h11M12 15.5l-3.5 5.5M12 15.5l3.5 5.5"/>',
 zeit:'<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 3h5M12 3v3.5"/>',
 cardio:'<path d="M2.5 13h4l2.2-6 3.8 12 3-9 1.8 3h4.2"/>',
 liste:'<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.5M4.5 12h.5M4.5 17.5h.5"/>',
 regler:'<path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20"/><circle cx="15" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>',
 balken:'<path d="M5 20V11M12 20V5M19 20v-6"/>',
 uhr:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'
};
const CHEV='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

const pad=function(n){return String(n).padStart(2,"0");};
const clone=function(o){return JSON.parse(JSON.stringify(o));};
const esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});};
const nf=function(n){return Number(n).toLocaleString("de-DE",{maximumFractionDigits:2});};
function parseNum(str){
  const t=String(str).trim().replace(/\s/g,"").replace(",",".");
  if(t===""||!/^\d*\.?\d*$/.test(t))return null;
  const n=parseFloat(t);
  return isFinite(n)&&n>=0?Math.round(n*100)/100:null;
}
function iso(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function dt(s){return new Date(s+"T12:00:00");}
function todayISO(){return iso(new Date());}
function dNum(s){const d=dt(s);return pad(d.getDate())+"."+pad(d.getMonth()+1)+".";}
function dShort(s){return WD[dt(s).getDay()]+", "+dNum(s);}
function dFull(s){return dNum(s)+dt(s).getFullYear();}
function daysSince(s){return Math.round((dt(todayISO())-dt(s))/864e5);}
function agoText(n){return n<=0?"heute":n===1?"gestern":"vor "+n+" Tagen";}
function norm(s){return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/ß/g,"ss");}
function hit(text,q){return norm(q).split(/\s+/).filter(Boolean).every(function(w){return text.indexOf(w)>=0;});}
function clock(ms){const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+":"+pad(m):String(m))+":"+pad(s%60);}
function sign(n){n=Math.round(n*100)/100;return n>0?"+"+nf(n):n<0?"−"+nf(-n):"±0";}
function plural(n,one,many){return n+" "+(n===1?one:many);}
function fmtSet(kind,v){
  if(kind==="wr")return nf(v[0])+" × "+nf(v[1]);
  if(kind==="r")return nf(v[0])+" Wdh.";
  if(kind==="s")return nf(v[0])+" s";
  return nf(v[0])+"\u00a0min"+(v[1]!=null?" · "+nf(v[1])+"\u00a0km":"")+(v[2]!=null?" · "+nf(v[2])+"\u00a0hm":"");
}
/* Dauer-Übungen dürfen freiwillig Strecke und Höhenmeter tragen: v ist [min], [min, km] oder [min, km, hm], km darf dabei null sein. */
const ZUSATZ={incline:["km","hm"],laufen:["km"],crosstrainer:["km"],ergometer:["km"],rudergeraet:["km"],stepper:[],seilspringen:[]};
function zusatz(ex){return ZUSATZ[ex]||["km"];}
/* Leere und 0-Werte am Ende weglassen, damit „keine Angabe“ überall gleich aussieht */
function kuerzen(v){
  const w=v.map(function(x,i){return i&&!x?null:x;});
  while(w.length>1&&w[w.length-1]==null)w.pop();
  return w;
}
function fmtSets(kind,sets){return sets.map(function(v){return fmtSet(kind,v);}).join(" · ");}
function icon(k){return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICON[k]||ICON.maschine)+"</svg>";}
function uid(){return crypto.randomUUID();}
export {WT,KINDS,UNIT,STEPS,EQS,EQ_LOCAL,EQ_DEF,VAR_DEF,CATS,CHEV,pad,clone,esc,nf,uid,parseNum,iso,dt,todayISO,dNum,dShort,dFull,daysSince,agoText,norm,hit,clock,sign,plural,fmtSet,fmtSets,zusatz,kuerzen,icon};

/* Auswertung ohne Oberfläche: Reihen, Rekorde, Kennzahlen, Zeiträume. Getestet in tests/statistik.test.mjs. */
import {EQ_LOCAL,iso,dt,dNum,plural} from "./basis.js";

/* Eine Reihe ist Übung + Variante, an Kabelzug, Maschine und Multipresse zusätzlich das Studio. Nur darin sind Gewichte vergleichbar. */
export function reihenSchluessel(ex,v,st){return ex+"/"+v.id+(EQ_LOCAL[v.eq]?"@"+st:"");}
export function schluesselTeile(k){const at=k.indexOf("@"),b=at<0?k:k.slice(0,at),sl=b.indexOf("/");return {ex:b.slice(0,sl),vid:b.slice(sl+1),st:at<0?null:k.slice(at+1)};}

function gueltig(kind,v){return kind==="wr"?v[1]>0:v[0]>0;}
export function besser(kind,a,b){if(!b)return true;return kind==="wr"?(a[0]>b[0]||(a[0]===b[0]&&a[1]>b[1])):a[0]>b[0];}
/* Geschätzte Maximalkraft nach Epley */
export function e1rm(s){return s[1]===1?s[0]:Math.round(s[0]*(1+s[1]/30)*10)/10;}

/* Alle Reihen aus den Einheiten, älteste zuerst, ohne Aufwärmsätze. variante(ex,vid) liefert die Variante. */
export function reihen(einheiten,variante){
  const R={};
  einheiten.slice().sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:(a.start||0)-(b.start||0);}).forEach(function(s){
    const by={};
    s.items.forEach(function(it){it.sets.forEach(function(o){
      if(o.w)return;
      const k=reihenSchluessel(it.ex,variante(it.ex,o.vid),s.st);
      (by[k]=by[k]||[]).push(o.v);
    });});
    Object.keys(by).forEach(function(k){(R[k]=R[k]||[]).push({d:s.d,eid:s.id,st:s.st,sets:by[k]});});
  });
  return R;
}

/* Rekorde einer Reihe. top: schwerster Satz (bei gleichem Gewicht mehr Wiederholungen), Datum des ersten Erreichens.
   erst: wann das Rekordgewicht zum ersten Mal bewegt wurde. schritte: je Einheit höchstens ein Schritt. */
export function rekorde(reihe,kind,proSeite){
  const R={kind:kind,n:reihe.length,top:null,erst:null,e1:null,vol:null,summe:null,km:null,hm:null,schritte:[]};
  reihe.forEach(function(e){
    let tag=null,tot=0;
    e.sets.forEach(function(s){
      if(!gueltig(kind,s))return;
      if(besser(kind,s,tag))tag=s;
      if(kind==="wr"){const x=e1rm(s);if(!R.e1||x>R.e1.x)R.e1={x:x,v:s,d:e.d};tot+=s[0]*s[1];}else tot+=s[0];
    });
    if(!tag)return;
    if(kind==="min")["km","hm"].forEach(function(m){const x=kennzahl(kind,m,e.sets);if(x!=null&&(!R[m]||x>R[m].x))R[m]={x:x,d:e.d};});
    if(besser(kind,tag,R.top&&R.top.v)){
      if(!R.top||tag[0]>R.top.v[0])R.erst=e.d;
      R.top={v:tag,d:e.d};R.schritte.push({d:e.d,v:tag});
    }
    if(kind==="wr"){tot=Math.round(tot*(proSeite?2:1));if(tot>0&&(!R.vol||tot>R.vol.x))R.vol={x:tot,d:e.d};}
    else{tot=Math.round(tot*100)/100;if(!R.summe||tot>R.summe.x)R.summe={x:tot,d:e.d};}
  });
  return R;
}
/* Welche Sätze einer laufenden Übung übertreffen den bisherigen Rekord? Ohne Vorwerte gibt es keinen Rekord. */
export function neueRekorde(sets,schluessel,kindVon,R){
  const best={},aus=[];
  sets.forEach(function(o,i){
    if(o.w)return;
    const k=schluessel(o.vid),kind=kindVon(o.vid);
    if(!(k in best))best[k]=R[k]?rekorde(R[k],kind,false).top:null;
    if(best[k]&&gueltig(kind,o.v)&&besser(kind,o.v,best[k].v)){aus.push(i);best[k]={v:o.v};}
  });
  return aus;
}

/* Strecke und Höhenmeter erscheinen erst, wenn die Reihe solche Werte enthält */
export function kennzahlen(kind,reihe){
  if(kind==="min"){
    const hat=function(i){return (reihe||[]).some(function(e){return e.sets.some(function(s){return s[i]!=null;});});};
    return [["top","Dauer","Längste Dauer"],["summe","Summe","Dauer zusammen"]].concat(hat(1)?[["km","Strecke","Strecke zusammen","km"]]:[],hat(2)?[["hm","Höhe","Höhenmeter zusammen","hm"]]:[]);
  }
  return kind==="wr"?[["top","Gewicht","Höchstes Gewicht"],["e1","Maximalkraft","Geschätzte Maximalkraft"],["vol","Volumen","Volumen"]]:[["top","Bestwert","Bester Wert"],["summe","Summe","Summe"]];
}
export function kennzahl(kind,m,sets,proSeite){
  const ok=sets.filter(function(s){return gueltig(kind,s);});
  if(!ok.length)return null;
  if(m==="e1")return Math.max.apply(null,ok.map(e1rm));
  if(m==="vol")return Math.round(ok.reduce(function(a,s){return a+s[0]*s[1];},0)*(proSeite?2:1));
  if(m==="km"||m==="hm"){
    const i=m==="km"?1:2,w=ok.filter(function(s){return s[i]!=null;});
    return w.length?Math.round(w.reduce(function(a,s){return a+s[i];},0)*100)/100:null;
  }
  if(m==="summe")return Math.round(ok.reduce(function(a,s){return a+s[0];},0)*100)/100;
  return Math.max.apply(null,ok.map(function(s){return s[0];}));
}

const MON=["Jan","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"];
const MONL=["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
export function monatKurz(i){return MON[i];}
export function kalenderwoche(d){
  const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())),day=x.getUTCDay()||7;
  x.setUTCDate(x.getUTCDate()+4-day);
  return Math.ceil(((x-new Date(Date.UTC(x.getUTCFullYear(),0,1)))/864e5+1)/7);
}
/* Die letzten 12 Wochen ("w") oder Monate ("m") bis heute (ISO-Datum) mit der Zahl der Einheiten */
export function zeitraum(span,einheiten,heute){
  const t=dt(heute),out=[],plus=function(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;};
  if(span==="m")for(let i=11;i>=0;i--){
    const a=new Date(t.getFullYear(),t.getMonth()-i,1,12),b=new Date(a.getFullYear(),a.getMonth()+1,0,12);
    out.push({a:iso(a),b:iso(b),lab:MON[a.getMonth()],tip:MONL[a.getMonth()]+" "+a.getFullYear()});
  }else{
    const mo=plus(t,-((t.getDay()+6)%7));
    for(let i=11;i>=0;i--){const a=plus(mo,-7*i),b=plus(a,6);out.push({a:iso(a),b:iso(b),lab:String(kalenderwoche(a)),tip:"KW "+kalenderwoche(a)+", "+dNum(iso(a))+" bis "+dNum(iso(b))});}
  }
  out.forEach(function(o){o.v=einheiten.filter(function(s){return s.d>=o.a&&s.d<=o.b;}).length;o.vt=plural(o.v,"Einheit","Einheiten");});
  return out;
}

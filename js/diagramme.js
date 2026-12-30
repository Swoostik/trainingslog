/* Diagramme als SVG, dazu Antippen, Wischen und Pfeiltasten */
import {esc,nf,dNum} from "./basis.js";
import {monatKurz} from "./statistik.js";
const r1=function(n){return Math.round(n*10)/10;};
function niceScale(lo,hi){
  if(lo===hi){const p=lo===0?1:Math.max(1,Math.abs(lo)*0.1);lo-=p;hi+=p;}
  const raw=(hi-lo)/3,pow=Math.pow(10,Math.floor(Math.log10(raw))),n=raw/pow;
  const step=(n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*pow;
  let min=Math.floor(lo/step)*step;const max=Math.ceil(hi/step)*step;
  if(min<0)min=0;
  const ticks=[];
  for(let t=min;t<=max+step*0.001;t+=step)ticks.push(Math.round(t*100)/100);
  return {min:min,max:max,ticks:ticks};
}
export function barChart(b,label,axis){
  const W=356,H=178,L=26,R=8,T=18,B=40,pw=W-L-R,ph=H-T-B,n=b.length,slot=pw/n,bw=Math.min(24,Math.max(8,slot-10));
  const max=Math.max(2,Math.max.apply(null,b.map(function(x){return x.v;}))),top=max<=4?max:Math.ceil(max/2)*2;
  const ticks=top<=4?Array.from({length:top+1},function(_,i){return i;}):[0,top/2,top];
  const fy=function(v){return r1(T+ph-(v/top)*ph);},y0=fy(0);
  let s='<svg viewBox="0 0 '+W+" "+H+'" role="img" aria-label="'+esc(label)+'">';
  ticks.forEach(function(t){s+='<line class="grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+fy(t)+'" y2="'+fy(t)+'"/><text class="ax" x="'+(L-6)+'" y="'+(fy(t)+4)+'" text-anchor="end">'+t+"</text>";});
  b.forEach(function(x,i){
    const cx=r1(L+slot*i+slot/2),x0=r1(cx-bw/2),yy=fy(x.v);
    if(x.v>0){
      const r=Math.min(4,y0-yy);
      s+='<path class="balken" data-i="'+i+'" d="M'+x0+","+y0+"V"+(yy+r)+"Q"+x0+","+yy+" "+(x0+r)+","+yy+"H"+r1(x0+bw-r)+"Q"+r1(x0+bw)+","+yy+" "+r1(x0+bw)+","+(yy+r)+"V"+y0+'Z"/>';
    }
    s+='<text class="ax" x="'+cx+'" y="'+(T+ph+16)+'" text-anchor="middle">'+esc(x.lab)+"</text>";
  });
  const lastB=b[n-1];
  if(lastB.v>0)s+='<text class="dl" x="'+r1(L+slot*(n-1)+slot/2)+'" y="'+(fy(lastB.v)-6)+'" text-anchor="middle">'+lastB.v+"</text>";
  s+='<text class="ax" x="'+r1(L+pw/2)+'" y="'+(H-5)+'" text-anchor="middle">'+esc(axis)+"</text>";
  b.forEach(function(x,i){s+='<rect class="hit" data-i="'+i+'" x="'+r1(L+slot*i)+'" y="'+T+'" width="'+r1(slot)+'" height="'+(ph+20)+'" tabindex="0" role="button" aria-label="'+esc(x.tip+": "+x.vt)+'"/>';});
  return s+"</svg>";
}
/* Punktgröße: bei vielen Einheiten kleiner, der letzte Punkt bleibt betont */
function R0(p,i){return p.length>25&&i<p.length-1?2.6:4;}
export function lineChart(p,label){
  const W=356,H=198,L=38,R=16,T=26,B=30,pw=W-L-R,ph=H-T-B;
  const t0=p[0].t,t1=p[p.length-1].t,span=Math.max(1,t1-t0);
  const sc=niceScale(Math.min.apply(null,p.map(function(a){return a.v;})),Math.max.apply(null,p.map(function(a){return a.v;})));
  const fx=function(t){return p.length===1?L+pw/2:L+((t-t0)/span)*pw;};
  const fy=function(v){return T+ph-((v-sc.min)/(sc.max-sc.min))*ph;};
  p.forEach(function(a){a.x=r1(fx(a.t));a.y=r1(fy(a.v));});
  let s='<svg viewBox="0 0 '+W+" "+H+'" role="img" aria-label="'+esc(label)+'">';
  sc.ticks.forEach(function(t){const y=r1(fy(t));s+='<line class="grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text class="ax" x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+nf(t)+"</text>";});
  let labels=[];
  const d0=new Date(t0),m=new Date(d0.getFullYear(),d0.getMonth()+1,1,12);
  for(;m.getTime()<=t1;m.setMonth(m.getMonth()+1))labels.push({x:r1(fx(m.getTime())),txt:monatKurz(m.getMonth()),a:"middle"});
  if(labels.length<2){
    labels=[{x:p[0].x,txt:dNum(p[0].d),a:p.length===1?"middle":"start"}];
    if(p.length>1)labels.push({x:p[p.length-1].x,txt:dNum(p[p.length-1].d),a:"end"});
  }
  let lastX=-99;
  labels.forEach(function(l){
    if(l.x-lastX<26)return;lastX=l.x;
    s+='<line class="grid" x1="'+l.x+'" x2="'+l.x+'" y1="'+(T+ph)+'" y2="'+(T+ph+4)+'"/><text class="ax" x="'+l.x+'" y="'+(T+ph+17)+'" text-anchor="'+l.a+'">'+l.txt+"</text>";
  });
  if(p.length>1)s+='<path class="ln" d="M'+p.map(function(a){return a.x+","+a.y;}).join("L")+'"/>';
  s+='<line class="cross" x1="0" x2="0" y1="'+T+'" y2="'+(T+ph)+'" visibility="hidden"/>';
  p.forEach(function(a,i){s+='<circle class="pt" data-i="'+i+'" cx="'+a.x+'" cy="'+a.y+'" r="'+R0(p,i)+'"/>';});
  const li=p.length-1;let mi=0;
  p.forEach(function(a,i){if(a.v>p[mi].v)mi=i;});
  const lab=function(a,anchor,unten){return '<text class="dl" x="'+a.x+'" y="'+r1(a.y+(unten?18:-9))+'" text-anchor="'+anchor+'">'+nf(a.v)+"</text>";};
  /* Kommt die Linie von oben, steht die Zahl unter dem letzten Punkt */
  s+=lab(p[li],p.length===1?"middle":"end",p.slice(-6,-1).some(function(a){return a.v>p[li].v;})&&p[li].y<T+ph-16);
  if(p[mi].v>p[li].v&&p[li].x-p[mi].x>44)s+=lab(p[mi],p[mi].x<L+18?"start":"middle");
  return s+'<rect class="hitl" x="'+L+'" y="'+T+'" width="'+pw+'" height="'+(ph+B)+'"/></svg>';
}
function placeTip(tip,c,x,y){
  const w=c.clientWidth,tw=tip.offsetWidth;
  tip.style.left=Math.max(tw/2+4,Math.min(w-tw/2-4,x))+"px";
  tip.style.top=Math.max(tip.offsetHeight+2,y)+"px";
}
/* daten.bar und daten.line sind die Punkte der gerade gezeichneten Diagramme */
export function bindCharts(daten){
  const cb=document.querySelector('.chart[data-chart="bar"]');
  if(cb){
    const tip=cb.querySelector(".tip"),data=daten.bar;
    const hide=function(){tip.hidden=true;cb.querySelectorAll(".balken.on").forEach(function(b){b.classList.remove("on");});};
    const show=function(i){
      hide();
      const hit=cb.querySelector('.hit[data-i="'+i+'"]'),mark=cb.querySelector('.balken[data-i="'+i+'"]');
      if(mark)mark.classList.add("on");
      tip.firstChild.textContent=data[i].vt;tip.lastChild.textContent=data[i].tip;tip.hidden=false;
      const r=cb.getBoundingClientRect(),h=hit.getBoundingClientRect(),m=mark?mark.getBoundingClientRect():null;
      placeTip(tip,cb,h.left+h.width/2-r.left,(m?m.top:h.bottom-30)-r.top-6);
    };
    cb.querySelectorAll(".hit").forEach(function(el){
      const i=+el.dataset.i;
      el.addEventListener("pointerenter",function(){show(i);});
      el.addEventListener("click",function(){show(i);});
      el.addEventListener("focus",function(){show(i);});
      el.addEventListener("blur",hide);
      el.addEventListener("pointerleave",function(ev){if(ev.pointerType==="mouse")hide();});
    });
  }
  const cl=document.querySelector('.chart[data-chart="line"]');
  if(cl){
    const p=daten.line,tip=cl.querySelector(".tip"),svg=cl.querySelector("svg"),cross=cl.querySelector(".cross"),dots=cl.querySelectorAll(".pt");
    let at=-1;
    const show=function(i){
      at=i;const a=p[i];
      cross.setAttribute("x1",a.x);cross.setAttribute("x2",a.x);cross.setAttribute("visibility","visible");
      dots.forEach(function(el,k){el.setAttribute("r",k===i?6:R0(p,k));});
      tip.firstChild.textContent=a.vt;tip.lastChild.textContent=a.tip;tip.hidden=false;
      const k=cl.clientWidth/356;
      placeTip(tip,cl,a.x*k,a.y*k-12);
    };
    const hide=function(){at=-1;cross.setAttribute("visibility","hidden");dots.forEach(function(el,k){el.setAttribute("r",R0(p,k));});tip.hidden=true;};
    const near=function(ev){
      const r=svg.getBoundingClientRect(),x=(ev.clientX-r.left)*(356/r.width);let b=0;
      p.forEach(function(a,i){if(Math.abs(a.x-x)<Math.abs(p[b].x-x))b=i;});
      show(b);
    };
    const hit=cl.querySelector(".hitl");
    hit.addEventListener("pointermove",near);
    hit.addEventListener("pointerdown",near);
    hit.addEventListener("pointerleave",function(ev){if(ev.pointerType==="mouse")hide();});
    cl.addEventListener("focus",function(){if(at<0)show(p.length-1);});
    cl.addEventListener("blur",hide);
    cl.addEventListener("keydown",function(ev){
      if(ev.key!=="ArrowLeft"&&ev.key!=="ArrowRight")return;
      ev.preventDefault();
      show(Math.max(0,Math.min(p.length-1,(at<0?p.length-1:at)+(ev.key==="ArrowLeft"?-1:1))));
    });
  }
}

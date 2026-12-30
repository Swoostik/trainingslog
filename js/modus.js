/* Setzt den Farbmodus vor dem ersten Bild, damit nichts aufblitzt. */
(function(){
  var w="auto";
  try{w=localStorage.getItem("trainingslog-modus")||"auto";}catch(_){}
  var q=window.matchMedia("(prefers-color-scheme:dark)");
  window.setModus=function(neu){
    if(neu){w=neu;try{localStorage.setItem("trainingslog-modus",neu);}catch(_){}}
    var dunkel=w==="dunkel"||(w!=="hell"&&q.matches);
    document.documentElement.setAttribute("data-modus",dunkel?"dunkel":"hell");
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute("content",dunkel?"#000000":"#F1F4F9");
    return w;
  };
  window.setModus();
  q.addEventListener("change",function(){window.setModus();});
})();

/* Shoeb & Fabbiha wedding soundtrack: starts after the Bismillah visual when the browser allows audible autoplay.
   Audio must be supplied separately as a properly licensed website asset. */
(function(){
"use strict";
var FILE="For_The_Rest_Of_My_Life%20(1).mp3";
var isIntro=!!document.getElementById("film");
var root=document.documentElement;
var started=false;
var btn=document.createElement("button");
btn.type="button";
btn.className="sf-soundtrack-toggle";
btn.setAttribute("aria-label","Play wedding nasheed");
btn.hidden=true;
btn.innerHTML='<span class="sf-soundtrack-icon" aria-hidden="true">♫</span><span class="sf-soundtrack-label">Play Nasheed</span>';
var audio=document.createElement("audio");
audio.src=FILE;
audio.preload="none";
audio.loop=true;
audio.volume=0.18;
audio.setAttribute("playsinline","");
audio.setAttribute("aria-hidden","true");
document.body.appendChild(audio);
document.body.appendChild(btn);
var label=btn.querySelector(".sf-soundtrack-label");
function refresh(){
 if(audio.error){btn.hidden=true;return;}
 var playing=!audio.paused;
 var silent=audio.muted;
 label.textContent=!playing?"Play Nasheed":silent?"Unmute":"Mute";
 btn.setAttribute("aria-label",!playing?"Play wedding nasheed":silent?"Unmute wedding nasheed":"Mute wedding nasheed");
 btn.setAttribute("aria-pressed",playing&&!silent?"true":"false");
}
function begin(){
 if(started)return;
 started=true;
 // Check before requesting the recording: no broken control if the file has not yet been uploaded.
 fetch(FILE,{method:"HEAD",cache:"no-store"}).then(function(res){
   if(!res.ok)return;
   btn.hidden=false;
   refresh();
   var p=audio.play();
   if(p && typeof p.then==="function")p.then(refresh).catch(refresh);
   else refresh();
 }).catch(function(){/* Keep invitation usable if offline or track unavailable. */});
}
btn.addEventListener("click",function(){
 if(audio.paused || audio.muted){
   audio.muted=false;
   var p=audio.play();
   if(p && typeof p.then==="function")p.then(refresh).catch(refresh);
   else refresh();
 }else{
   audio.muted=true;
   refresh();
 }
});
audio.addEventListener("play",refresh);
audio.addEventListener("pause",refresh);
audio.addEventListener("error",refresh);
if(isIntro){
 if(root.classList.contains("video-complete"))begin();
 else if(window.MutationObserver){
   var observer=new MutationObserver(function(){
     if(root.classList.contains("video-complete")){observer.disconnect();begin();}
   });
   observer.observe(root,{attributes:true,attributeFilter:["class"]});
 }else{
   // Very old browsers: only activate after a genuine cinematic end.
   document.getElementById("film").addEventListener("ended",begin);
 }
}else{
 // Invitation page: resume after navigation. A new page cannot bypass Safari's gesture policy.
 begin();
}
window.addEventListener("pagehide",function(){audio.pause();});
})();
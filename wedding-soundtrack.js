/* Shoeb & Fabbiha — background-only wedding nasheed.
   Attempts audible playback only after the Bismillah cinematic has completed.
   Browser autoplay policies may block sound until the next ordinary guest interaction.
   Do not change the cinematic or the curtain transition. */
(function(){
 "use strict";
 var file="For_The_Rest_Of_My_Life%20(1).mp3";
 var root=document.documentElement;
 var intro=document.getElementById("film");
 var audio=document.createElement("audio");
 var unlocked=false;
 var active=false;
 var attemptPending=false;
 var retryInstalled=false;
 audio.src=file;
 audio.loop=true;
 audio.volume=0.06;
 audio.preload="auto";
 audio.setAttribute("playsinline","");
 audio.setAttribute("aria-hidden","true");
 audio.style.display="none";
 document.body.appendChild(audio);

 function retryOnInteraction(){
   // Only an ordinary interaction can unlock sound in browsers that disallow autoplay.
   if(active)tryPlay();
 }
 function installRetry(){
   if(retryInstalled)return;
   retryInstalled=true;
   document.addEventListener("touchend",retryOnInteraction,true);
   document.addEventListener("pointerup",retryOnInteraction,true);
   document.addEventListener("click",retryOnInteraction,true);
   document.addEventListener("keydown",retryOnInteraction,true);
 }
 function removeRetry(){
   if(!retryInstalled)return;
   retryInstalled=false;
   document.removeEventListener("touchend",retryOnInteraction,true);
   document.removeEventListener("pointerup",retryOnInteraction,true);
   document.removeEventListener("click",retryOnInteraction,true);
   document.removeEventListener("keydown",retryOnInteraction,true);
 }
 function tryPlay(){
   if(!active||document.visibilityState==="hidden"||!audio.paused||attemptPending)return;
   attemptPending=true;
   try{
     var result=audio.play();
     if(result && typeof result.then==="function"){
       result.then(function(){
         attemptPending=false;unlocked=true;removeRetry();
       },function(){
         attemptPending=false;
         // Sound has been blocked; try again when the guest naturally interacts.
         installRetry();
       });
     }else{
       attemptPending=false;
       if(!audio.paused){unlocked=true;removeRetry();}
       else installRetry();
     }
   }catch(ignore){attemptPending=false;installRetry();}
 }
 function begin(){
   if(active)return;
   active=true;
   tryPlay();
 }
 // Page 1 stays completely silent during Bismillah and its cinematic.
 if(intro){
   if(root.classList.contains("video-complete"))begin();
   else if(window.MutationObserver){
     var observer=new MutationObserver(function(){
       if(root.classList.contains("video-complete")){
         observer.disconnect();
         begin();
       }
     });
     observer.observe(root,{attributes:true,attributeFilter:["class"]});
   }else{
     intro.addEventListener("ended",begin);
   }
 }else{
   // Page 2 is a separate document. Resume the loop as soon as browser allows.
   begin();
 }
 document.addEventListener("visibilitychange",function(){
   if(document.visibilityState==="visible" && active && (unlocked || retryInstalled))tryPlay();
 });
 window.addEventListener("pagehide",function(){audio.pause();});
})();
/* Shoeb & Fabbiha — background-only wedding nasheed.
   Attempts audible playback only after the Bismillah cinematic has completed.
   Browser autoplay policies may block sound until the next ordinary guest interaction.
   Do not change the cinematic or the curtain transition. */
(function(){
 "use strict";
 var file="For_The_Rest_Of_My_Life%20(1).mp3";
 var root=document.documentElement;
 var intro=document.getElementById("film");
 // Page 1 owns soundtrack while framing Page 2 to keep audio uninterrupted.
 try{
   if(window.parent!==window && window.parent.sfSoundtrackHost===true)return;
 }catch(ignore){}
 if(intro)window.sfSoundtrackHost=true;
 var audio=document.createElement("audio");
 var unlocked=false;
 var active=false;
 var attemptPending=false;
 var retryInstalled=false;
 audio.src=file;
 audio.loop=true;
 audio.volume=0.18;
 audio.preload="none";
 audio.setAttribute("playsinline","");
 audio.setAttribute("aria-hidden","true");
 audio.style.display="none";
 document.body.appendChild(audio);

 // Keep the original page alive behind the invitation. Normal navigation
 // destroys HTML audio and breaks continuity at the curtain transition.
 if(intro){
   var invitationOverlay=null;
   var previousOverflow=null;
   function closeInvitation(){
     if(!invitationOverlay)return;
     invitationOverlay.parentNode.removeChild(invitationOverlay);
     invitationOverlay=null;
     if(previousOverflow){
       document.documentElement.style.overflow=previousOverflow.html;
       document.body.style.overflow=previousOverflow.body;
       previousOverflow=null;
     }
     document.title="Shoeb & Fabbiha | Wedding Invitation";
   }
   window.sfOpenCelebration=function(destination){
     if(invitationOverlay)return true;
     if(!document.body||!window.HTMLIFrameElement)return false;
     var target;
     try{target=new URL(destination,location.href);}
     catch(error){return false;}
     if(target.origin!==location.origin || !target.pathname.endsWith("/celebration-ivory-2026.html"))return false;
     var overlay=document.createElement("div");
     overlay.id="sf-audio-persistent-invitation";
     overlay.setAttribute("aria-label","Wedding invitation");
     overlay.style.cssText="position:fixed;inset:0;width:100%;height:100%;z-index:100010;background:#fff9f0;overflow:hidden";
     var iframe=document.createElement("iframe");
     iframe.title="Shoeb and Fabbiha wedding celebration details";
     iframe.setAttribute("scrolling","yes");
     iframe.style.cssText="display:block;width:100%;height:100%;margin:0;padding:0;border:0;background:#fff9f0";
     iframe.src=target.href;
     iframe.addEventListener("load",function(){
       // Home should return to the original intro, not nest it in an iframe.
       try{
         var back=iframe.contentDocument.querySelector("a.nav-home");
         if(back)back.addEventListener("click",function(ev){
           if(ev.button!==0||ev.metaKey||ev.ctrlKey||ev.altKey||ev.shiftKey)return;
           ev.preventDefault();
           window.location.href="index.html";
         });
       }catch(ignore){}
     });
     overlay.appendChild(iframe);
     invitationOverlay=overlay;
     previousOverflow={html:document.documentElement.style.overflow,body:document.body.style.overflow};
     document.documentElement.style.overflow="hidden";
     document.body.style.overflow="hidden";
     document.body.appendChild(overlay);
     document.title="Shoeb & Fabbiha | The Celebration";
     try{history.pushState({sfAudioInvitation:true},"",target.pathname+target.search+target.hash);}catch(ignore){}
     return true;
   };
   window.addEventListener("popstate",function(event){
     if(invitationOverlay && !(event.state && event.state.sfAudioInvitation))closeInvitation();
   });
   // Warm the soundtrack while the cinematic plays, avoiding playback delay.
   var preloadOnce=false;
   intro.addEventListener("playing",function(){
     if(preloadOnce)return;
     preloadOnce=true;
     audio.preload="auto";
     try{audio.load();}catch(ignore){}
   },false);
 }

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
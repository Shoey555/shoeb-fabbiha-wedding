/* Shoeb & Fabbiha · 6% background-only nasheed.
   Stable two-page navigation is deliberately preserved. iOS/WebKit controls
   audible autoplay; a normal touch/scroll can start sound if autoplay is denied.
   No music button, iframe, forced navigation, or cinematic changes. */
(function(){
  "use strict";
  var file="For_The_Rest_Of_My_Life%20(1).mp3";
  var root=document.documentElement;
  var intro=document.getElementById("film");
  var ua=navigator.userAgent||"";
  var isIOS=/iPhone|iPad|iPod/.test(ua)||
    (/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  var key="sf-wedding-audio-handoff-v3";
  var audio=document.createElement("audio");
  var eligible=!intro,attempting=false,warmed=false,retryInstalled=false,pausedForPagehide=false;
  var resumePosition=null;
  audio.src=file;
  audio.loop=true;
  audio.volume=0.06;
  audio.preload="none";
  audio.setAttribute("playsinline","");
  audio.setAttribute("aria-hidden","true");
  audio.style.display="none";
  document.body.appendChild(audio);

  // Only carry a recent, real position from Page 1 into Page 2.
  if(!intro){
    try{
      var state=JSON.parse(sessionStorage.getItem(key)||"null");
      if(state&&state.playing===true&&Date.now()-state.at<30000&&
         typeof state.position==="number"&&isFinite(state.position)){
        resumePosition=Math.max(0,state.position+(Date.now()-state.at)/1000);
      }
    }catch(ignore){}
  }
  function restorePosition(){
    if(resumePosition===null)return;
    try{
      if(audio.duration>0&&isFinite(audio.duration)){
        audio.currentTime=Math.max(0,Math.min(audio.duration-.05,resumePosition%audio.duration));
        resumePosition=null;
      }
    }catch(ignore){}
  }
  audio.addEventListener("loadedmetadata",restorePosition,false);
  function warm(){
    if(warmed)return;
    warmed=true;
    audio.preload="auto";
    // A preloaded recording eliminates unnecessary audio startup latency.
    try{audio.load();}catch(ignore){}
  }
  function isLeavingIntro(event){
    if(!intro)return false;
    var el=event&&event.target;
    while(el&&el!==document){
      if(el.tagName==="A"&&el.classList&&el.classList.contains("enter"))return true;
      el=el.parentNode;
    }
    return false;
  }
  function interaction(event){
    if(!eligible||pausedForPagehide||isLeavingIntro(event))return;
    tryPlay();
  }
  function installRetry(){
    if(retryInstalled)return;
    retryInstalled=true;
    // "touchstart" is the ordinary scroll gesture on an iPhone.
    document.addEventListener("touchstart",interaction,{passive:true,capture:true});
    document.addEventListener("touchend",interaction,{passive:true,capture:true});
    document.addEventListener("pointerdown",interaction,true);
    document.addEventListener("click",interaction,true);
    document.addEventListener("keydown",interaction,true);
  }
  function removeRetry(){
    if(!retryInstalled)return;
    retryInstalled=false;
    document.removeEventListener("touchstart",interaction,true);
    document.removeEventListener("touchend",interaction,true);
    document.removeEventListener("pointerdown",interaction,true);
    document.removeEventListener("click",interaction,true);
    document.removeEventListener("keydown",interaction,true);
  }
  function tryPlay(){
    if(!eligible||pausedForPagehide||document.visibilityState==="hidden"||
       !audio.paused||attempting||audio.error)return;
    attempting=true;
    try{
      var result=audio.play();
      if(result&&typeof result.then==="function"){
        result.then(function(){
          attempting=false;
          removeRetry();
        },function(){
          attempting=false;
          // Safari rejected automatic sound; retry only on a real gesture.
          installRetry();
        });
      }else{
        attempting=false;
        if(!audio.paused)removeRetry();
        else installRetry();
      }
    }catch(ignore){attempting=false;installRetry();}
  }
  audio.addEventListener("pause",function(){
    if(eligible&&!pausedForPagehide&&document.visibilityState==="visible")installRetry();
  },false);

  function begin(){
    if(!eligible)eligible=true;
    warm();
    installRetry();
    // On the iPhone destination page, a new document has lost the old
    // user's activation. Attempting autoplay there causes a one-second blip.
    // Let the next natural tap or scroll start it, without a separate button.
    if(!intro&&isIOS)return;
    tryPlay();
  }

  if(intro){
    // Keep the first cinematic's download first in the network queue;
    // warm the audio only once the Bismillah visual has become ready.
    intro.addEventListener("playing",warm,false);
    if(window.MutationObserver){
      var observer=new MutationObserver(function(){
        if(root.classList.contains("safari-intro-ready")||
           root.classList.contains("film-frame-ready"))warm();
        if(root.classList.contains("video-complete")){
          observer.disconnect();
          begin();
        }
      });
      observer.observe(root,{attributes:true,attributeFilter:["class"]});
      if(root.classList.contains("video-complete")){observer.disconnect();begin();}
      else if(root.classList.contains("safari-intro-ready"))warm();
    }else{
      intro.addEventListener("ended",begin,false);
    }
  }else{
    begin();
  }

  document.addEventListener("visibilitychange",function(){
    if(document.visibilityState==="visible"&&eligible&&!audio.paused)return;
    if(document.visibilityState==="visible"&&eligible)installRetry();
  },false);
  window.addEventListener("pageshow",function(event){
    if(event.persisted){
      pausedForPagehide=false;
      if(eligible)installRetry();
    }
  },false);
  window.addEventListener("pagehide",function(){
    if(eligible){
      try{sessionStorage.setItem(key,JSON.stringify({
        at:Date.now(),position:audio.currentTime||0,
        playing:!audio.paused&&!audio.muted
      }));}catch(ignore){}
    }
    pausedForPagehide=true;
    try{audio.pause();}catch(ignore){}
  },false);
})();
const V="optima-2026.12.10-1246";
const SHELL=["./","./index.html","./cloud.js","./manifest.webmanifest","./data.enc.json","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png"];
const FONTS="optima-fonts",FB="optima-firebase";
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!==FONTS&&k!==FB).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("message",e=>{if(e.data==="skip")self.skipWaiting()});
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET")return;
  const u=new URL(r.url);
  /* la version de test (/beta/) a son propre service worker : ne pas l'intercepter */
  if(u.origin===location.origin&&u.pathname.includes("/beta/")&&!location.pathname.includes("/beta/"))return;
  if(u.origin===location.origin){
    if(r.mode==="navigate"){e.respondWith(caches.match("./index.html",{ignoreSearch:true}).then(m=>m||fetch(r)));return}
    e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||fetch(r)));return;
  }
  if(u.hostname==="www.gstatic.com"&&u.pathname.startsWith("/firebasejs/")){
    e.respondWith(caches.open(FB).then(c=>c.match(r).then(m=>m||fetch(r).then(x=>{if(x.ok)c.put(r,x.clone());return x}))));return;
  }
  if(u.hostname==="fonts.googleapis.com"||u.hostname==="fonts.gstatic.com"){
    e.respondWith(caches.open(FONTS).then(c=>c.match(r).then(m=>{const n=fetch(r).then(x=>{c.put(r,x.clone());return x}).catch(()=>m);return m||n})));
  }
});

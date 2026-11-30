// Virtual Labs service worker. Scope: /labs/ only.
// Adds cross-origin isolation headers to lab pages (needed for live input) and caches the big compiler files.
const CACHE='cpp-lab-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.cache==='only-if-cached'&&r.mode!=='same-origin')return;
  const url=new URL(r.url);
  if(url.origin!==location.origin)return; // never touch other sites
  e.respondWith((async()=>{
    let res;
    if(url.pathname.includes('/labs/pkg/')){const c=await caches.open(CACHE); res=await c.match(r); if(!res){res=await fetch(r); if(res.ok) await c.put(r,res.clone());}}
    else res=await fetch(r);
    if(res.status===0||res.type==='opaque')return res;
    const h=new Headers(res.headers);
    h.set('Cross-Origin-Embedder-Policy','require-corp'); h.set('Cross-Origin-Opener-Policy','same-origin'); h.set('Cross-Origin-Resource-Policy','same-origin');
    return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h});
  })());
});

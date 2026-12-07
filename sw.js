/* FORGE 0.7.6.1 — app shell only. Change BUILD with every deployed app release. */
'use strict';
const BUILD='0.7.6.1';
const SCOPE=self.registration.scope;
const PREFIX='forge-shell:'+SCOPE+':';
const CACHE=PREFIX+BUILD;
const urls=['index.html','manifest.webmanifest','forge-icon.png','forge-icon-192.png'].map(n=>new URL(n,SCOPE).href);
const shell=urls[0];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // Download a coherent release before replacing the active version.
    const responses=await Promise.all(urls.map(u=>fetch(u,{cache:'reload',credentials:'same-origin'})));
    if(responses.some(r=>!r.ok||r.redirected))throw new Error('Incomplete FORGE release');
    if(!(await responses[0].clone().text()).includes('<meta name="forge-build" content="'+BUILD+'">'))throw new Error('FORGE version mismatch');
    const manifest=await responses[1].clone().json();
    if(manifest.name!=='FORGE')throw new Error('Invalid manifest');
    if(responses.slice(2).some(r=>!r.headers.get('content-type')?.startsWith('image/')))throw new Error('Missing app icon');
    const cache=await caches.open(CACHE);
    await Promise.all(urls.map((u,i)=>cache.put(u,responses[i])));
  })());
  // Updates wait for explicit activation or all previous clients to close.
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // Never touch other applications' caches, localStorage or IndexedDB.
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{
  if(event.data?.type!=='FORGE_ACTIVATE')return;
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const others=clients.filter(c=>c.id!==event.source?.id&&c.url.startsWith(SCOPE));
    if(others.length){event.source?.postMessage({type:'FORGE_UPDATE_BLOCKED'});return}
    await self.skipWaiting();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(u.origin!==new URL(SCOPE).origin)return;
  const isShell=req.mode==='navigate'&&(u.pathname===new URL(SCOPE).pathname||u.pathname===new URL(shell).pathname);
  const key=isShell?shell:urls.includes(u.href)?u.href:null;
  if(!key)return; // do not cache links, exports, user data, API calls, etc.
  event.respondWith((async()=>{
    const cached=await caches.match(key,{cacheName:CACHE});
    if(cached)return cached;
    try{const r=await fetch(req);if(isShell||key===shell){if(!r.ok||!(await r.clone().text()).includes('<meta name="forge-build" content="'+BUILD+'">'))throw new Error('Cached build unavailable');}return r}catch{
      return new Response('FORGE application files are unavailable. Reconnect to the internet and reopen FORGE.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    }
  })());
});

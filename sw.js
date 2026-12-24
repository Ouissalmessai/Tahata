const key='tahata-02',base=new URL('./',self.location.href),assets=['./','index.html','app.js','style.css','manifest.webmanifest','icon-192.png','icon-512.png','sprint.jpg','beep0.wav','beep1.wav','beep2.wav'];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(key); await c.addAll(assets.map(x=>new Request(new URL(x,base),{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(n!==key&&(n.startsWith('tahata-')||n==='interval-v1'))await caches.delete(n);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==base.origin||!assets.some(a=>new URL(a,base).pathname===u.pathname))return;
 e.respondWith(caches.open(key).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
});
self.addEventListener('message',e=>{if(e.data==='ready')e.ports[0]?.postMessage(key)});

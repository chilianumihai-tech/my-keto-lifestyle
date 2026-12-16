const PREFIX='my-keto-shell-';const CACHE=PREFIX+'0.1.0-'+new URL(self.registration.scope).pathname;
const BASE=new URL('./',self.location.href);
const SHELL=['index.html','styles.css','src/app.js','src/domain.js','src/db.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png'].map(x=>new URL(x,BASE).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(SHELL.map(url=>new Request(url,{cache:'reload'})));})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key.endsWith('-'+new URL(self.registration.scope).pathname)&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==BASE.origin||!u.pathname.startsWith(BASE.pathname))return;if(r.mode==='navigate'){event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(new URL('index.html',BASE).href))||fetch(r);})());}else if(SHELL.includes(u.href)){event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(r))||fetch(r);})());}});

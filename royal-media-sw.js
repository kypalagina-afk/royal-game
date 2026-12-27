const scope = self.registration.scope;
const cacheName = 'royal-media-v1:'+scope;
const mediaFile = /\.(?:png|jpe?g|webp|gif|avif|svg|ico|mp3|wav|ogg|mp4|webm)$/i;
const recentMedia = new Map();

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

function fullMedia(url, response) {
  if (!recentMedia.has(url)) {
    if (recentMedia.size >= 2) recentMedia.delete(recentMedia.keys().next().value);
    const body = response.blob().catch(error => {
      recentMedia.delete(url);
      throw error;
    });
    recentMedia.set(url, body);
  }
  return recentMedia.get(url);
}

async function mediaResponse(request) {
  try {
    const cache = await caches.open(cacheName);
    const response = await cache.match(request.url);
    if (response) {
      const range = request.headers.get('range');
      if (!range) return response;
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
      if (match && (match[1] || match[2])) {
        const body = await fullMedia(request.url, response);
        const start = match[1] ? Number(match[1]) : Math.max(0, body.size-Number(match[2]));
        const end = match[1] && match[2] ? Math.min(Number(match[2]),body.size-1) : body.size-1;
        if (start >= body.size || start > end) {
          return new Response(null, {status:416,headers:{'Content-Range':`bytes */${body.size}`}});
        }
        return new Response(body.slice(start,end+1), {
          status:206,
          headers:{
            'Content-Type':response.headers.get('Content-Type') || body.type,
            'Content-Length':String(end-start+1),
            'Content-Range':`bytes ${start}-${end}/${body.size}`,
            'Accept-Ranges':'bytes',
          },
        });
      }
    }
  } catch { /* The browser can still retrieve media without the local cache. */ }
  return fetch(request);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method==='GET' && request.url.startsWith(scope) && mediaFile.test(new URL(request.url).pathname)) {
    event.respondWith(mediaResponse(request));
  }
});

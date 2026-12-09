"use strict";
// public/enc.js is generated from vite/workers/enc.ts by yarn build:encryption-worker.
const worker = self;
worker.addEventListener('install', (event) => {
    event.waitUntil(worker.skipWaiting()); // Activate worker immediately
});
worker.addEventListener('activate', (event) => {
    event.waitUntil(worker.clients.claim()); // Become available to all pages
});
function base64Decode(encoded) {
    return Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0)).buffer;
}
const decrypt = async (key, iv, file) => {
    const ivArray = base64Decode(iv);
    const cryptoKey = await crypto.subtle.importKey('jwk', key, { name: 'AES-CTR' }, true, ['encrypt', 'decrypt']);
    const result = await crypto.subtle.decrypt({ name: 'AES-CTR', counter: ivArray, length: 64 }, cryptoKey, file);
    return result;
};
const getUrlParams = (url) => {
    const urlObj = new URL(url, location.origin);
    const rawKey = urlObj.searchParams.get('key');
    if (!rawKey) {
        throw new Error('Missing "key" query param');
    }
    const k = atob(decodeURIComponent(rawKey));
    urlObj.searchParams.delete('key');
    const { key, iv, name, type } = JSON.parse(k);
    const newUrl = urlObj.href.replace('/file-decrypt/', '/');
    return { key, iv, url: newUrl, name, type };
};
worker.addEventListener('fetch', (event) => {
    if (!event.request.url.includes('/file-decrypt/')) {
        return;
    }
    try {
        const { url, key, iv, name, type } = getUrlParams(event.request.url);
        const requestToFetch = new Request(url, {
            ...event.request,
            mode: 'cors',
        });
        event.respondWith(caches.match(requestToFetch).then((response) => {
            if (response) {
                return response;
            }
            return fetch(requestToFetch)
                .then(async (res) => {
                const file = await res.arrayBuffer();
                if (res.status !== 200 || file.byteLength === 0) {
                    console.error('Failed to fetch file', { req: requestToFetch, res });
                    return res;
                }
                const result = await decrypt(key, iv, file);
                const newHeaders = new Headers(res.headers);
                newHeaders.set('Content-Disposition', `inline; filename="${name}"`);
                newHeaders.set('Content-Type', String(type));
                const response = new Response(result, {
                    status: res.status,
                    statusText: res.statusText,
                    headers: newHeaders,
                });
                await caches.open('v1').then((cache) => {
                    void cache.put(requestToFetch, response.clone());
                });
                return response;
            })
                .catch((error) => {
                console.error('Fetching failed:', error);
                throw error;
            });
        }));
    }
    catch (error) {
        console.error(error);
        throw error;
    }
});
worker.addEventListener('message', async (event) => {
    if (event.data.type !== 'attachment-download') {
        return;
    }
    const data = event.data;
    const requestToFetch = new Request(data.url);
    const { url, key, iv } = getUrlParams(data.url);
    const res = (await caches.match(requestToFetch)) ?? (await fetch(url));
    const file = await res.arrayBuffer();
    const result = await decrypt(key, iv, file);
    event.source.postMessage({
        id: data.id,
        type: 'attachment-download-result',
        result,
    });
});

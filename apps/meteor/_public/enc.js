self.addEventListener('install', function (event) {
	event.waitUntil(self.skipWaiting()); // Activate worker immediately
});

self.addEventListener('activate', function (event) {
	event.waitUntil(self.clients.claim()); // Become available to all pages
});

function base64Decode(string) {
	string = atob(string);
	const length = string.length,
		buf = new ArrayBuffer(length),
		bufView = new Uint8Array(buf);
	for (var i = 0; i < string.length; i++) {
		bufView[i] = string.charCodeAt(i);
	}
	return buf;
}

function base64DecodeString(string) {
	return atob(string);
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


	const k = base64DecodeString(decodeURIComponent(rawKey));

	urlObj.searchParams.delete('key');

	const { key, iv, name, type } = JSON.parse(k);

	const newUrl = urlObj.href.replace('/file-decrypt/', '/');

	return { key, iv, url: newUrl, name, type };
};

const DECRYPTED_FILES_CACHE = 'v1';

let cacheGeneration = 0;

self.addEventListener('message', (event) => {
	if (event.data.type !== 'clear-decrypted-cache') {
		return;
	}

	cacheGeneration++;
	event.waitUntil(caches.delete(DECRYPTED_FILES_CACHE));
});

self.addEventListener('fetch', (event) => {
	if (!event.request.url.includes('/file-decrypt/')) {
		return;
	}

	try {
		const { url, key, iv, name, type } = getUrlParams(event.request.url);

		const requestToFetch = new Request(url, {
			...event.request,
			mode: 'cors',
			cache: 'no-store',
		});

		const generation = cacheGeneration;

		event.respondWith(
			caches.match(event.request).then((response) => {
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
						newHeaders.set('Content-Disposition', 'inline; filename="' + name + '"');
						newHeaders.set('Content-Type', type);

						const response = new Response(result, {
							status: res.status,
							statusText: res.statusText,
							headers: newHeaders,
						});

						try {
							const cache = await caches.open(DECRYPTED_FILES_CACHE);
							if (generation === cacheGeneration) {
								await cache.put(event.request, response.clone());
							}
						} catch (error) {
							console.warn('Failed to cache decrypted file', error);
						}

						return response;
					})
					.catch((error) => {
						console.error('Fetching failed:', error);

						throw error;
					});
			}),
		);
	} catch (error) {
		console.error(error);
		throw error;
	}
});

self.addEventListener('message', async (event) => {
	if (event.data.type !== 'attachment-download') {
		return;
	}

	const requestToFetch = new Request(event.data.url);

	const { url, key, iv } = getUrlParams(event.data.url);
	const cached = await caches.match(requestToFetch);
	const result = cached ? await cached.arrayBuffer() : await decrypt(key, iv, await (await fetch(url)).arrayBuffer());
	event.source.postMessage({
		id: event.data.id,
		type: 'attachment-download-result',
		result,
	});
	// .catch((error) => {
	// 	console.error('Posting message failed:', error);
	// 	event.source.postMessage({
	// 		id: event.data.id,
	// 		type: 'attachment-download-result',
	// 		error,
	// 	});
	// });
});

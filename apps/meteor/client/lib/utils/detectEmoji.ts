import { emoji } from '../emoji';

type DetectedEmoji = { name: string; className: string; image?: string; content: string };

const MAX_CACHED_TEXTS = 2000;
const cache = new Map<string, DetectedEmoji[]>();
let cachedVersion = emoji.version;

export const detectEmoji = (text: string): DetectedEmoji[] => {
	// Cached results are only valid until the emoji packages change.
	if (cachedVersion !== emoji.version) {
		cache.clear();
		cachedVersion = emoji.version;
	}

	const cached = cache.get(text);
	if (cached) {
		return cached;
	}

	const html = Object.values(emoji.packages)
		.reverse()
		.reduce((html, { render }) => render(html), text);

	const div = document.createElement('div');
	div.innerHTML = html;

	const detected = Array.from(div.querySelectorAll('span')).map((span) => ({
		name: span.title,
		className: span.className,
		image: span.style.backgroundImage || undefined,
		content: span.textContent || '',
	}));

	if (cache.size >= MAX_CACHED_TEXTS) {
		cache.delete(cache.keys().next().value ?? '');
	}
	cache.set(text, detected);

	return detected;
};

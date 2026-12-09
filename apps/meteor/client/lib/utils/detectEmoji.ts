import { getEmojiData } from '../../../lib/emoji-native/generateEmojiData';
import { getUnicodeToShortcodeMap } from '../../../lib/emoji-native/getEmojiConfig';
import { emoji } from '../emoji';
import { getURL } from '../getURL';

type EmojiDescriptor = { name: string; className: string; image?: string; content: string };

const cache = new Map<string, EmojiDescriptor[]>();

export const detectEmoji = (text: string): EmojiDescriptor[] => {
	const cached = cache.get(text);
	if (cached) {
		return cached;
	}

	const result = resolveEmoji(text);

	if (cache.size > 2000) {
		const first = cache.keys().next().value;
		if (first !== undefined) {
			cache.delete(first);
		}
	}
	cache.set(text, result);

	return result;
};

function resolveEmoji(text: string): EmojiDescriptor[] {
	const shortcodeMatch = text.match(/^:([a-zA-Z0-9_+-]+):$/);
	if (shortcodeMatch) {
		const descriptor = resolveShortcode(shortcodeMatch[1]);
		return descriptor ? [descriptor] : [];
	}

	if (!text.includes(':')) {
		const descriptor = resolveUnicode(text);
		return descriptor ? [descriptor] : [];
	}

	return resolveViaRender(text);
}

function resolveShortcode(shortcode: string): EmojiDescriptor | undefined {
	const key = `:${shortcode}:`;
	const entry = emoji.list[key];
	if (!entry) {
		return undefined;
	}

	if (entry.emojiPackage === 'emojiCustom') {
		return resolveCustomEmoji(shortcode, entry);
	}

	const { emojiList } = getEmojiData();
	const nativeEntry = emojiList[key];
	if (nativeEntry?.unicode) {
		return { name: key, className: 'emoji', image: undefined, content: nativeEntry.unicode };
	}

	return undefined;
}

function resolveUnicode(text: string): EmojiDescriptor | undefined {
	const unicodeMap = getUnicodeToShortcodeMap();
	const shortcode = unicodeMap.get(text);
	if (shortcode) {
		return { name: shortcode, className: 'emoji', image: undefined, content: text };
	}
	return undefined;
}

function resolveCustomEmoji(shortcode: string, entry: (typeof emoji.list)[string]): EmojiDescriptor {
	let emojiName = shortcode;
	let data = entry;

	if (data.aliasOf) {
		emojiName = data.aliasOf;
		data = emoji.list[`:${emojiName}:`] ?? data;
	}

	const { extension, etag } = data as any;
	const url = extension ? getURL(`/emoji-custom/${encodeURIComponent(emojiName)}.${extension}${etag ? `?etag=${etag}` : ''}`) : undefined;

	return {
		name: `:${shortcode}:`,
		className: 'emoji emoji--custom',
		image: url ? `url(${url})` : undefined,
		content: `:${shortcode}:`,
	};
}

function resolveViaRender(text: string): EmojiDescriptor[] {
	const packages = Object.values(emoji.packages) as { render: (text: string) => string }[];
	const html = packages.reverse().reduce<string>((html, { render }) => render(html), text);
	const div = document.createElement('div');
	div.innerHTML = html;
	return Array.from(div.querySelectorAll('span')).map((span) => ({
		name: span.title,
		className: span.className,
		image: span.style.backgroundImage || undefined,
		content: span.innerText,
	}));
}

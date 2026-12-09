import { getEmojiData } from '../../../lib/emoji-native/generateEmojiData';
import { emoji } from '../emoji/lib';
import { getURL } from '../getURL';

const emojiList = emoji.list as Record<string, { emojiPackage: string; aliasOf?: string; extension?: string; etag?: string }>;
const emojiPackages = emoji.packages as Record<string, { render(emojiName: string): string }>;

export const renderEmoji = (emojiName: string): string | undefined => {
	const emojiPackageName = emojiList[emojiName]?.emojiPackage;
	if (emojiPackageName) {
		const emojiPackage = emojiPackages[emojiPackageName];
		return emojiPackage.render(emojiName);
	}

	return undefined;
};

type EmojiParserResult = {
	'className'?: string;
	'name': string;
	'data-title'?: string;
	'children'?: string;
	'image'?: string;
};

const EMPTY_RESULT: EmojiParserResult = { 'className': '', 'data-title': '', 'children': '', 'name': '', 'image': '' };

const cache = new Map<string, EmojiParserResult>();

function resolveEmojiDirect(emojiName: string): EmojiParserResult | undefined {
	const entry = emojiList[emojiName];
	if (!entry) {
		return undefined;
	}

	if (entry.emojiPackage === 'emojiCustom') {
		let name = emojiName.replace(/:/g, '');
		let data = entry;

		if (data.aliasOf) {
			name = data.aliasOf;
			data = emojiList[`:${name}:`] ?? data;
		}

		const url = data.extension
			? getURL(`/emoji-custom/${encodeURIComponent(name)}.${data.extension}${data.etag ? `?etag=${data.etag}` : ''}`)
			: undefined;

		return {
			'className': 'emoji emoji--custom',
			'data-title': emojiName,
			name,
			'children': emojiName,
			'image': url ? `url(${url})` : undefined,
		};
	}

	const { emojiList: nativeList } = getEmojiData();
	const nativeEntry = nativeList[emojiName];
	if (nativeEntry?.unicode) {
		return {
			'className': 'emoji',
			'data-title': emojiName,
			'name': '',
			'children': nativeEntry.unicode,
		};
	}

	return undefined;
}

function resolveViaDOM(emojiName: string): EmojiParserResult {
	const html = renderEmoji(emojiName);
	if (!html) {
		return EMPTY_RESULT;
	}

	const div = document.createElement('div');
	div.innerHTML = html;

	const el = div.firstElementChild;
	if (!el) {
		return EMPTY_RESULT;
	}

	const image =
		el instanceof HTMLElement
			? el.style.backgroundImage
			: (Object.fromEntries((el.getAttribute('style') || '')?.split(';').map((s) => s.split(':'))) as Record<string, string>)[
					'background-image'
				];

	return {
		'className': el.getAttribute('class') || '',
		'data-title': el.getAttribute('data-title') || '',
		'name': el.getAttribute('name') || '',
		'children': el.innerHTML,
		image,
	};
}

export const getEmojiClassNameAndDataTitle = (emojiName: string): EmojiParserResult => {
	const cached = cache.get(emojiName);
	if (cached) {
		return cached;
	}

	const result = resolveEmojiDirect(emojiName) ?? resolveViaDOM(emojiName);

	if (cache.size > 1000) {
		const first = cache.keys().next().value;
		if (first !== undefined) {
			cache.delete(first);
		}
	}
	cache.set(emojiName, result);

	return result;
};

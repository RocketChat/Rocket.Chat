import type { EmojiPickerItem, CategoriesIndexes, LoadMoreItem, RowItem } from '@rocket.chat/ui-emoji-picker';
import { CUSTOM_CATEGORY, getCategoriesList, removeFromRecent } from '@rocket.chat/ui-emoji-picker';

import { emoji, emojiEmitter } from './lib';

export const createEmojiListByCategorySubscription = (
	customItemsLimit: number,
	actualTone: number,
	recentEmojis: string[],
	setRecentEmojis: (emojis: string[]) => void,
	setQuickReactions: () => void,
	isEmojiRestricted: (emojiName: string) => boolean,
): [subscribe: (onStoreChange: () => void) => () => void, getSnapshot: () => ReturnType<typeof createPickerEmojis>] => {
	let result: ReturnType<typeof createPickerEmojis> = [[], []];
	updateRecent(recentEmojis);

	const sub = (cb: () => void) => {
		result = createPickerEmojis(customItemsLimit, actualTone, recentEmojis, setRecentEmojis, isEmojiRestricted);
		setQuickReactions();
		return emojiEmitter.on('updated', () => {
			result = createPickerEmojis(customItemsLimit, actualTone, recentEmojis, setRecentEmojis, isEmojiRestricted);
			setQuickReactions();
			cb();
		});
	};

	return [sub, () => result];
};

export const createPickerEmojis = (
	customItemsLimit: number,
	actualTone: number,
	recentEmojis: string[],
	setRecentEmojis: (emojis: string[]) => void,
	isEmojiRestricted: (emojiName: string) => boolean,
): [EmojiPickerItem[], CategoriesIndexes] => {
	const categories = getCategoriesList(emoji);
	const categoriesIndexes: CategoriesIndexes = [];

	const mappedCategories = categories.reduce<EmojiPickerItem[]>((acc, category) => {
		categoriesIndexes.push({ key: category.key, index: acc.length });
		acc.push({ category: category.key, i18n: category.i18n });
		acc.push(...createEmojiList(customItemsLimit, category.key, actualTone, recentEmojis, setRecentEmojis, isEmojiRestricted));
		return acc;
	}, []);

	return [mappedCategories, categoriesIndexes];
};

export const createEmojiList = (
	customItemsLimit: number,
	category: string,
	actualTone: number | null,
	recentEmojis: string[],
	setRecentEmojis: (emojis: string[]) => void,
	isEmojiRestricted: (emojiName: string) => boolean,
): (RowItem | LoadMoreItem)[] => {
	const items: RowItem = [];
	const emojiPackages = Object.entries(emoji.packages);
	let count = 0;
	let limited = false;

	emojiPackages.forEach(([packageName, emojiPackage]) => {
		if (!emojiPackage.emojisByCategory?.[category]) {
			return;
		}
		const _total = emojiPackage.emojisByCategory[category].length;
		const total = category === CUSTOM_CATEGORY ? customItemsLimit - count : _total;
		for (let i = 0; i < total; i++) {
			const current = emojiPackage.emojisByCategory[category][i];
			if (isEmojiRestricted(current)) {
				continue;
			}

			const tone = actualTone && actualTone > 0 && emojiPackage.toneList.hasOwnProperty(current) ? `_tone${actualTone}` : '';

			const emojiToRender = `:${current}${tone}:`;

			const actualEmoji = emoji.list[emojiToRender];
			if (!actualEmoji) {
				removeFromRecent(emojiToRender, recentEmojis, setRecentEmojis);
				return;
			}

			// A custom emoji with the same name overrides the native one (including its tones), so skip the native duplicate
			if (packageName === 'native' && emoji.list[`:${current}:`]?.emojiPackage === 'emojiCustom') {
				continue;
			}

			const actualPackage = actualEmoji.emojiPackage;
			const image = emoji.packages[actualPackage].renderPicker(emojiToRender);
			if (!image) {
				continue;
			}
			items.push({ emoji: current, image, category });
			count++;
		}

		if (_total > total) {
			limited = true;
		}
	});

	const rowCount = 9;
	const rowList: Array<RowItem | LoadMoreItem> = Array.from({ length: Math.ceil(items.length / rowCount) }).map(() => []);

	for (let i = 0; i < rowList.length; i++) {
		const row = items.slice(i * rowCount, i * rowCount + rowCount);
		rowList[i] = row;
	}

	if (rowList.length === 0) {
		rowList.push([]);
	}

	if (limited) {
		rowList.push({ loadMore: true });
	}

	return rowList;
};

// There's no need to dispatchUpdate here. This helper is called before the list is generated.
// This means that the recent list will always be up to date by the time it is used.
export const updateRecent = (recentList: string[]) => {
	const recentPkgList: string[] = emoji.packages.base.emojisByCategory.recent;
	recentList?.forEach((_emoji) => {
		!recentPkgList.includes(_emoji) && recentPkgList.push(_emoji);
	});
};

export const replaceEmojiInRecent = ({ oldEmoji, newEmoji }: { oldEmoji: string; newEmoji: string }) => {
	const recentPkgList: string[] = emoji.packages.base.emojisByCategory.recent;
	const pos = recentPkgList.indexOf(oldEmoji);

	if (pos !== -1) {
		recentPkgList[pos] = newEmoji;
		emoji.dispatchUpdate();
	}
};

const getEmojiRender = (emojiName: string) => {
	const emojiPackageName = emoji.list[emojiName]?.emojiPackage;
	const emojiPackage = emoji.packages[emojiPackageName];
	return emojiPackage?.render(emojiName);
};

export const getFrequentEmoji = (frequentEmoji: string[]) => {
	return frequentEmoji?.map((frequentEmoji) => {
		return { emoji: frequentEmoji, image: getEmojiRender(`:${frequentEmoji}:`) };
	});
};

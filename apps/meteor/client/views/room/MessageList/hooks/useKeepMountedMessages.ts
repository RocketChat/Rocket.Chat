import type { IMessage } from '@rocket.chat/core-typings';

import type { GroupedMessage } from '../lib/groupFileMessages';

const KEEP_MOUNTED_EMBEDS_LIMIT = 5;

/** `leadingRows` counts the rows the list renders above the first message, such as a header or a loader. */
export const useKeepMountedMessages = (
	messages: IMessage[],
	leadingRows: number,
	isTextOnly: (message: IMessage) => boolean = () => false,
): number[] => {
	const olderEmbeds = new Set(
		messages
			.filter(
				(message) =>
					!isTextOnly(message) &&
					message.urls?.some(({ meta }) => meta?.oembedHtml && ['rich', 'video'].includes(meta.ogType || meta.oembedType)),
			)
			.slice(0, -KEEP_MOUNTED_EMBEDS_LIMIT),
	);

	return messages.reduce<number[]>((acc, message, index) => {
		// Keep mounted anything with an embed that reloads when re-mounted: file
		// attachments (audio/video players) and URL previews (e.g. YouTube iframes).
		// Otherwise virtua recycles them on scroll-to-bottom (new message / reaction
		// growing a message) and the iframe flickers.
		//
		// Don't extend this to other message/attachment types just to preserve some local
		// UI state. Every match here stays mounted for the life of the list regardless of
		// scroll position, so it only scales for the "needs a live browser resource" case
		// above and adding more to it defeats virtualization in media-heavy channels.
		const hasUrlPreview = message.urls?.some((url) => Object.keys(url.meta ?? {}).length > 0 || !!url.headers) ?? false;
		if ((message.files?.length ?? 0) > 0 || (hasUrlPreview && !olderEmbeds.has(message))) {
			acc.push(index + leadingRows);
		}
		return acc;
	}, []);
};

/** `leadingRows` counts the rows the list renders above the first message, such as a header or a loader. */
export const useKeepMountedGroupedMessages = (
	groupedMessages: GroupedMessage[],
	leadingRows: number,
	isTextOnly: (message: IMessage) => boolean = () => false,
): number[] => {
	const keepMounted = useKeepMountedMessages(
		groupedMessages.map(({ message }) => message),
		leadingRows,
		isTextOnly,
	);
	const withFiles = groupedMessages.flatMap(({ files }, index) => (files.length ? [index + leadingRows] : []));

	return [...new Set([...keepMounted, ...withFiles])].sort((a, b) => a - b);
};

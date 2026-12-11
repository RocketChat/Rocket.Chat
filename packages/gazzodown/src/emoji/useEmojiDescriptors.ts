import type * as MessageParser from '@rocket.chat/message-parser';
import DOMPurify from 'dompurify';
import { useContext, useMemo } from 'react';

import { MarkupInteractionContext } from '../MarkupInteractionContext';

const MAX_CACHED_FALLBACKS = 2000;
const sanitizedCache = new Map<string, string>();

const sanitize = (fallback: string): string => {
	const cached = sanitizedCache.get(fallback);
	if (cached !== undefined) {
		return cached;
	}

	const sanitized = DOMPurify.sanitize(fallback);
	if (sanitizedCache.size >= MAX_CACHED_FALLBACKS) {
		sanitizedCache.delete(sanitizedCache.keys().next().value ?? '');
	}
	sanitizedCache.set(fallback, sanitized);

	return sanitized;
};

export const useEmojiDescriptors = (emoji: MessageParser.Emoji) => {
	const { detectEmoji } = useContext(MarkupInteractionContext);

	const fallback = useMemo(() => ('unicode' in emoji ? emoji.unicode : `:${emoji.shortCode ?? emoji.value.value}:`), [emoji]);

	const sanitizedFallback = useMemo(() => sanitize(fallback), [fallback]);

	const descriptors = useMemo(() => {
		const detected = detectEmoji?.(sanitizedFallback);
		return detected?.length !== 0 ? detected : undefined;
	}, [detectEmoji, sanitizedFallback]);

	return { descriptors, sanitizedFallback };
};

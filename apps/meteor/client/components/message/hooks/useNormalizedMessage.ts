import type { IMessage } from '@rocket.chat/core-typings';
import { useMemo } from 'react';

import { useMessageQuote } from '../../../lib/e2ee/useMessageQuote';
import type { MessageWithMdEnforced } from '../../../lib/parseMessageTextToAstMarkdown';
import { useMessageListNormalizer } from '../list/MessageListContext';

/**
 * Returns the message ready to render: markdown text parsed to an AST per the room's
 * display settings, encrypted file attachments pointed at `/file-decrypt`, and the message it replies to as a quote.
 * Needed because the stored message holds raw text and ciphertext URLs, which the UI can't show as-is.
 */
export const useNormalizedMessage = <TMessage extends IMessage>(message: TMessage): MessageWithMdEnforced => {
	const normalize = useMessageListNormalizer();
	const quote = useMessageQuote(message);

	return useMemo(() => normalize(message, quote), [normalize, message, quote]);
};

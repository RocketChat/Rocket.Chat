import type { MessageAttachment } from '@rocket.chat/core-typings';

import { splitQuoteAttachments } from './splitQuoteAttachments';

const quote = {
	author_name: 'alice',
	author_icon: '/avatar/alice',
	message_link: 'http://localhost/channel/general?msg=a',
	text: 'quoted',
};
const stored: MessageAttachment[] = [quote, { text: 'first' }, quote, { text: 'second' }];

describe('splitQuoteAttachments', () => {
	it('should say where each attachment that is not a quote is in the stored message', () => {
		const { quotes, attachments, attachmentIndexes } = splitQuoteAttachments(stored, { t: undefined });

		expect(quotes).toHaveLength(2);
		expect(attachments).toEqual([{ text: 'first' }, { text: 'second' }]);
		expect(attachmentIndexes).toEqual([1, 3]);
	});

	it('should give no position to the attachments of an encrypted message, which are the decrypted ones', () => {
		expect(splitQuoteAttachments(stored, { t: 'e2e' }).attachmentIndexes).toBeUndefined();
	});
});

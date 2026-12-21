import type { MessageAttachment, MessageAttachmentAction } from '@rocket.chat/core-typings';
import { render } from '@testing-library/react';

import { splitQuoteAttachments } from '../../../lib/utils/splitQuoteAttachments';
import Attachments from './Attachments';

const mockDefaultAttachment = jest.fn();

jest.mock('./attachments/DefaultAttachment', () => ({
	__esModule: true,
	default: (props: unknown) => {
		mockDefaultAttachment(props);
		return null;
	},
}));

const quote = {
	author_name: 'alice',
	author_icon: '/avatar/alice',
	message_link: 'http://localhost/channel/general?msg=a',
	text: 'quoted',
};
const nested: MessageAttachmentAction = { text: 'nested', actions: [] };
const stored: MessageAttachment[] = [quote, { text: 'first', actions: [] }, quote, { text: 'second', actions: [] }];

describe('Attachments', () => {
	beforeEach(() => mockDefaultAttachment.mockClear());

	it('should tell each default attachment its position in the stored message, not in the list it was given', () => {
		const { attachments, attachmentIndexes } = splitQuoteAttachments(stored);

		render(<Attachments attachments={attachments} messageIndexes={attachmentIndexes} source={{ rid: 'room-id', mid: 'message-id' }} />);

		expect(mockDefaultAttachment.mock.calls.map(([props]) => props.location)).toEqual([
			{ rid: 'room-id', mid: 'message-id', attachmentIndex: 1 },
			{ rid: 'room-id', mid: 'message-id', attachmentIndex: 3 },
		]);
	});

	it('should not give a position to attachments whose position in the message is not known', () => {
		render(<Attachments attachments={[nested]} source={{ rid: 'room-id', mid: 'message-id' }} keyPrefix='0' />);

		expect(mockDefaultAttachment.mock.calls[0][0].location).toBeUndefined();
	});
});

import { getActionAttachmentBlocks } from './actionAttachmentBlocks';

describe('getActionAttachmentBlocks', () => {
	it('should name each button by its attachment and by its action in the stored attachment', () => {
		const blocks = getActionAttachmentBlocks(
			[
				{ type: 'button', text: 'Hidden', msg: 'no chat window' },
				{ type: 'button', text: 'Send', msg: 'hello', msg_in_chat_window: true },
				{ type: 'button', text: 'Docs', url: 'https://example.com' },
			],
			3,
		);

		expect(blocks).toEqual([
			{
				type: 'actions',
				appId: 'attachment-actions-core',
				blockId: '3',
				elements: [
					{
						type: 'button',
						appId: 'attachment-actions-core',
						blockId: '3',
						actionId: '1',
						text: { type: 'plain_text', text: 'Send' },
					},
					{
						type: 'button',
						appId: 'attachment-actions-core',
						blockId: '3',
						actionId: '2',
						text: { type: 'plain_text', text: 'Docs' },
						url: 'https://example.com',
					},
				],
			},
		]);
	});

	it('should render nothing when no action is visible', () => {
		expect(
			getActionAttachmentBlocks(
				[
					{ type: 'button', text: '', msg_in_chat_window: true },
					{ type: 'button', text: 'x' },
				],
				0,
			),
		).toEqual([]);
	});
});

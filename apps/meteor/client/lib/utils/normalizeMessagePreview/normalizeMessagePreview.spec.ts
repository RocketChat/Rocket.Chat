import { parse } from '@rocket.chat/message-parser';
import type { TFunction } from 'i18next';

import { createFakeMessage, createFakeMessageWithAttachment } from '../../../../tests/mocks/data';
import { emoji } from '../../emoji/lib';
import { normalizeMessagePreview } from './normalizeMessagePreview';

describe('normalizeMessagePreview', () => {
	const mockT = jest.fn((key: string) => key) as unknown as TFunction;

	beforeEach(() => {
		jest.clearAllMocks();
	});

	afterEach(() => {
		emoji.list = {};
	});

	describe('when message has msg property', () => {
		it('should return escaped HTML filtered markdown with emoji conversion', () => {
			const message = createFakeMessage({ msg: 'Hello :smile: world' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Hello 😄 world');
		});

		it('should filter markdown from message', () => {
			const message = createFakeMessage({ msg: '*bold* text' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('bold text');
		});

		it('should not escape HTML in message since React handles escaping', () => {
			const message = createFakeMessage({ msg: '<script>alert("xss")</script>' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('<script>alert("xss")</script>');
		});

		it('should convert emoji shortnames to unicode', () => {
			const message = createFakeMessage({ msg: 'Hello :smile: :heart:' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Hello 😄 ❤️');
		});

		it('should convert native emoji when the client registry is empty', () => {
			const message = createFakeMessage({ msg: 'Hello :smile: :troll:' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Hello 😄 🧌');
		});

		it('should keep the shortname of a custom emoji that shares it with a native emoji', () => {
			emoji.list[':troll:'] = { name: 'troll', extension: 'png', emojiPackage: 'emojiCustom' } as unknown as (typeof emoji.list)[string];

			const message = createFakeMessage({ msg: 'Hello :troll: :smile:' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Hello :troll: 😄');
		});

		it('should keep the shortname of a custom emoji alias that shares it with a native emoji', () => {
			emoji.list[':troll:'] = { emojiPackage: 'emojiCustom', aliasOf: 'trollface' };

			const message = createFakeMessage({ msg: 'Hello :troll: :smile:' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Hello :troll: 😄');
		});

		it('should keep the shortname of a custom emoji that shares it with a legacy emojione shortname', () => {
			emoji.list[':bride_with_veil:'] = { emojiPackage: 'emojiCustom', aliasOf: 'bride' };

			const message = createFakeMessage({ msg: 'Hello :bride_with_veil:' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Hello :bride_with_veil:');
		});

		it('should return an empty string when the message has no printable text', () => {
			const msg = '---';
			const message = createFakeMessage({ msg, md: parse(msg) });

			expect(normalizeMessagePreview(message, mockT)).toBe('');
		});

		it('should return undefined when message is empty', () => {
			const message = createFakeMessage({ msg: '' });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBeUndefined();
		});
	});

	describe('when message has a quote attachment', () => {
		const link = 'https://chat.example.com/channel/general?msg=original';
		const forward = `[ ](${link})\n`;
		const quote = { message_link: link, author_name: 'Alice', author_icon: '', text: 'Hello ||secret||' };

		it('should label a forward instead of previewing the quoted text', () => {
			const message = createFakeMessage({ msg: forward, attachments: [quote] });

			expect(normalizeMessagePreview(message, mockT)).toBe('Forwarded_message');
		});

		it('should label a forward that the server parsed', () => {
			const message = createFakeMessage({ msg: forward, md: parse(forward), attachments: [quote] });

			expect(normalizeMessagePreview(message, mockT)).toBe('Forwarded_message');
		});

		it('should label a forward of a forward', () => {
			const message = createFakeMessage({ msg: forward, attachments: [{ ...quote, text: forward, attachments: [quote] }] });

			expect(normalizeMessagePreview(message, mockT)).toBe('Forwarded_message');
		});

		it('should prefer the reply text over the label', () => {
			const msg = `${forward}My reply`;
			const message = createFakeMessage({ msg, md: parse(msg), attachments: [quote] });

			expect(normalizeMessagePreview(message, mockT)).toBe('My reply');
		});

		it('should prefer the title of a file sent with the quote over the label', () => {
			const message = createFakeMessage({ msg: forward, attachments: [quote, { type: 'file', title: 'report.pdf' }] });

			expect(normalizeMessagePreview(message, mockT)).toBe('report.pdf');
		});

		it('should keep the attachment label when the quoting message has no text at all', () => {
			const message = createFakeMessage({ msg: '', attachments: [quote] });

			expect(normalizeMessagePreview(message, mockT)).toBe('Sent_an_attachment');
		});
	});

	describe('when message has attachments', () => {
		it('should return attachment description when available', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						title: 'Attachment title',
						description: 'Attachment description',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Attachment description');
		});

		it('should return attachment title when description is not available', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						title: 'Attachment title',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Attachment title');
		});

		it('should return translation when attachment has no title or description', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						type: 'file',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Sent_an_attachment');
			expect(mockT).toHaveBeenCalledWith('Sent_an_attachment');
		});

		it('should find first attachment with title', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						type: 'file',
					},
					{
						title: 'Second attachment title',
					},
					{
						description: 'Third attachment description',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Second attachment title');
		});

		it('should find first attachment description', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						type: 'file',
					},
					{
						description: 'Second attachment description',
					},
					{
						title: 'Third attachment title',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Second attachment description');
		});

		it('should not escape HTML in attachment description since React handles escaping', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						description: '<script>alert("xss")</script>',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('<script>alert("xss")</script>');
		});

		it('should not escape HTML in attachment title since React handles escaping', () => {
			const message = createFakeMessageWithAttachment({
				msg: '',
				attachments: [
					{
						title: '<img src="x" onerror="alert(1)">',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('<img src="x" onerror="alert(1)">');
		});
	});

	describe('when message has both msg and attachments', () => {
		it('should prioritize msg over attachments', () => {
			const message = createFakeMessage({
				msg: 'Message text',
				attachments: [
					{
						title: 'Attachment title',
						description: 'Attachment description',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Message text');
		});
	});

	describe('when message has no msg and no attachments', () => {
		it('should return undefined', () => {
			const message = createFakeMessage({ msg: undefined });
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBeUndefined();
		});
	});

	describe('when message has empty attachments array', () => {
		it('should return "Sent_an_attachment"', () => {
			const message = createFakeMessage({
				msg: undefined,
				attachments: [],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Sent_an_attachment');
			expect(mockT).toHaveBeenCalledWith('Sent_an_attachment');
		});
	});

	describe('when message has attachments but none have title or description', () => {
		it('should return translation for Sent_an_attachment', () => {
			const message = createFakeMessage({
				msg: undefined,
				attachments: [
					{
						type: 'file',
					},
					{
						type: 'file',
					},
				],
			});
			const result = normalizeMessagePreview(message, mockT);

			expect(result).toBe('Sent_an_attachment');
			expect(mockT).toHaveBeenCalledWith('Sent_an_attachment');
		});
	});
});

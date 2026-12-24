import { afterEach, beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';

import { MESSAGE_MAX_PARSE_LENGTH_DEFAULT } from '../../../../lib/constants';
import { BeforeSaveMarkdownParser } from './BeforeSaveMarkdownParser';

const createMessage = (msg?: string, extra: any = {}) => ({
	_id: 'random',
	rid: 'GENERAL',
	ts: new Date(),
	u: {
		_id: 'userId',
		username: 'username',
	},
	_updatedAt: new Date(),
	msg: msg as string,
	...extra,
});

describe('Markdown parser', () => {
	beforeEach(() => {
		delete process.env.MESSAGE_MAX_PARSE_LENGTH;
	});

	afterEach(() => {
		delete process.env.MESSAGE_MAX_PARSE_LENGTH;
	});

	it('should do nothing if markdown parser is disabled', async () => {
		const markdownParser = new BeforeSaveMarkdownParser(false);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('hey'),
			config: {},
		});

		expect(message).to.not.have.property('md');
	});

	it('should do nothing for E2E messages', async () => {
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('hey', { t: 'e2e' }),
			config: {},
		});

		expect(message).to.not.have.property('md');
	});

	it('should skip parsing when msg exceeds MESSAGE_MAX_PARSE_LENGTH', async () => {
		process.env.MESSAGE_MAX_PARSE_LENGTH = '10';
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('a'.repeat(11)),
			config: {},
		});

		expect(message).to.not.have.property('md');
	});

	it('should parse normally when msg is within MESSAGE_MAX_PARSE_LENGTH', async () => {
		process.env.MESSAGE_MAX_PARSE_LENGTH = '100';
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('short msg'),
			config: {},
		});

		expect(message).to.have.property('md');
	});

	it('should parse normally when MESSAGE_MAX_PARSE_LENGTH is 0', async () => {
		process.env.MESSAGE_MAX_PARSE_LENGTH = '0';
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('short msg'),
			config: {},
		});

		expect(message).to.have.property('md');
	});

	it('should skip parsing when msg exceeds the default limit and MESSAGE_MAX_PARSE_LENGTH is unset', async () => {
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('a'.repeat(MESSAGE_MAX_PARSE_LENGTH_DEFAULT + 1)),
			config: {},
		});

		expect(message).to.not.have.property('md');
	});

	it('should parse msgs above the default limit when MESSAGE_MAX_PARSE_LENGTH is 0', async () => {
		process.env.MESSAGE_MAX_PARSE_LENGTH = '0';
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('a'.repeat(MESSAGE_MAX_PARSE_LENGTH_DEFAULT + 1)),
			config: {},
		});

		expect(message).to.have.property('md');
	});

	it('should parse markdown on the first attachment only', async () => {
		const markdownParser = new BeforeSaveMarkdownParser(true);

		const message = await markdownParser.parseMarkdown({
			message: createMessage('hey', {
				attachments: [
					{
						description: 'hey ho',
					},
					{
						description: 'lets go',
					},
				],
			}),
			config: {},
		});

		expect(message).to.have.property('md');

		const [attachment1, attachment2] = message.attachments || [];

		expect(attachment1).to.have.property('descriptionMd');
		expect(attachment2).to.not.have.property('descriptionMd');
	});

	it('should forward config options (katex, colors, customDomains, emoticons) for sync and async paths', async () => {
		process.env.MESSAGE_MAX_PARSE_LENGTH = '0';
		const markdownParser = new BeforeSaveMarkdownParser(true);
		const config = {
			colors: true,
			emoticons: false,
			customDomains: ['local'],
			katex: {
				dollarSyntax: true,
				parenthesisSyntax: true,
			},
		};

		const shortMsg = await markdownParser.parseMarkdown({
			message: createMessage('\\(x^2\\) $a^2$ gitlab.local :) color:#ff0000', {
				attachments: [{ description: 'gitlab.local $y^2$' }],
			}),
			config,
		});

		const shortInlines = (shortMsg.md?.[0] as any)?.value ?? [];
		expect(shortInlines).to.deep.include({ type: 'INLINE_KATEX', value: 'x^2' });
		expect(shortInlines).to.deep.include({ type: 'INLINE_KATEX', value: 'a^2' });
		expect(shortInlines).to.deep.include({ type: 'COLOR', value: { r: 255, g: 0, b: 0, a: 255 } });
		expect(shortInlines.some((n: any) => n.type === 'LINK' && n.value?.src?.value === '//gitlab.local')).to.equal(true);
		expect(shortInlines.some((n: any) => n.type === 'EMOJI')).to.equal(false);

		const attInlines = ((shortMsg.attachments?.[0] as any)?.descriptionMd?.[0] as any)?.value ?? [];
		expect(attInlines).to.deep.include({ type: 'INLINE_KATEX', value: 'y^2' });
		expect(attInlines.some((n: any) => n.type === 'LINK' && n.value?.src?.value === '//gitlab.local')).to.equal(true);

		const longPayload = `${'a '.repeat(2100)}\\(x^2\\) $a^2$ gitlab.local :) color:#ff0000`;
		const longMsg = await markdownParser.parseMarkdown({
			message: createMessage(longPayload, {
				attachments: [{ description: `${'b '.repeat(2100)}gitlab.local $z^2$` }],
			}),
			config,
		});

		const longInlines = (longMsg.md?.[0] as any)?.value ?? [];
		expect(longInlines).to.deep.include({ type: 'INLINE_KATEX', value: 'x^2' });
		expect(longInlines).to.deep.include({ type: 'INLINE_KATEX', value: 'a^2' });
		expect(longInlines).to.deep.include({ type: 'COLOR', value: { r: 255, g: 0, b: 0, a: 255 } });
		expect(longInlines.some((n: any) => n.type === 'LINK' && n.value?.src?.value === '//gitlab.local')).to.equal(true);
		expect(longInlines.some((n: any) => n.type === 'EMOJI')).to.equal(false);

		const longAttInlines = ((longMsg.attachments?.[0] as any)?.descriptionMd?.[0] as any)?.value ?? [];
		expect(longAttInlines).to.deep.include({ type: 'INLINE_KATEX', value: 'z^2' });
		expect(longAttInlines.some((n: any) => n.type === 'LINK' && n.value?.src?.value === '//gitlab.local')).to.equal(true);
	});

	it('should preserve nested list color and katex inlines on async path', async () => {
		process.env.MESSAGE_MAX_PARSE_LENGTH = '0';
		const markdownParser = new BeforeSaveMarkdownParser(true);
		const config = {
			colors: true,
			emoticons: false,
			customDomains: ['local'],
			katex: {
				dollarSyntax: true,
				parenthesisSyntax: true,
			},
		};

		const nestedLongMsg = await markdownParser.parseMarkdown({
			message: createMessage(`- ${'a '.repeat(2100)}top\n  - color:#ff0000\n  - \\(x^2\\)`, {
				attachments: [{ description: `- ${'b '.repeat(2100)}att\n  - color:#00ff00\n  - $z^2$` }],
			}),
			config,
		});

		const nestedItems = (nestedLongMsg.md?.[0] as any)?.value?.[0]?.nested?.[0]?.value ?? [];
		expect(nestedItems[0]?.value).to.deep.include({ type: 'COLOR', value: { r: 255, g: 0, b: 0, a: 255 } });
		expect(nestedItems[1]?.value).to.deep.include({ type: 'INLINE_KATEX', value: 'x^2' });

		const nestedAttItems = ((nestedLongMsg.attachments?.[0] as any)?.descriptionMd?.[0] as any)?.value?.[0]?.nested?.[0]?.value ?? [];
		expect(nestedAttItems[0]?.value).to.deep.include({ type: 'COLOR', value: { r: 0, g: 255, b: 0, a: 255 } });
		expect(nestedAttItems[1]?.value).to.deep.include({ type: 'INLINE_KATEX', value: 'z^2' });
	});
});

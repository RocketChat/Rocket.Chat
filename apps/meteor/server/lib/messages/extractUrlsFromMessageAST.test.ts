import { describe, it } from 'node:test';

import { expect } from 'chai';

import { extractUrlsFromMessageAST } from './extractUrlsFromMessageAST';

describe('extractUrlsFromMessageAST', () => {
	it('should extract URLs from LINK nodes', () => {
		const md = [
			{
				type: 'PARAGRAPH',
				value: [
					{
						type: 'LINK',
						value: {
							src: {
								type: 'PLAIN_TEXT',
								value: 'https://rocket.chat',
							},
							label: [
								{
									type: 'PLAIN_TEXT',
									value: 'rocket.chat',
								},
							],
						},
					},
				],
			},
		];

		const urls = extractUrlsFromMessageAST(md as any);
		expect(urls).to.deep.equal(['https://rocket.chat']);
	});

	it('should keep the protocol-relative // prefix of a LINK src as-is', () => {
		const md = [
			{
				type: 'PARAGRAPH',
				value: [
					{
						type: 'LINK',
						value: {
							src: {
								type: 'PLAIN_TEXT',
								value: '//github.com/RocketChat/Rocket.Chat',
							},
							label: [
								{
									type: 'PLAIN_TEXT',
									value: 'github.com/RocketChat/Rocket.Chat',
								},
							],
						},
					},
				],
			},
		];

		const urls = extractUrlsFromMessageAST(md as any);
		expect(urls).to.deep.equal(['//github.com/RocketChat/Rocket.Chat']);
	});

	it('should handle multiple links', () => {
		const md = [
			{
				type: 'PARAGRAPH',
				value: [
					{
						type: 'LINK',
						value: {
							src: {
								type: 'PLAIN_TEXT',
								value: 'https://rocket.chat',
							},
							label: [
								{
									type: 'PLAIN_TEXT',
									value: 'rocket.chat',
								},
							],
						},
					},
					{
						type: 'PLAIN_TEXT',
						value: ' and ',
					},
					{
						type: 'LINK',
						value: {
							src: {
								type: 'PLAIN_TEXT',
								value: '//github.com/RocketChat',
							},
							label: [
								{
									type: 'PLAIN_TEXT',
									value: 'github.com/RocketChat',
								},
							],
						},
					},
				],
			},
		];

		const urls = extractUrlsFromMessageAST(md as any);
		expect(urls).to.deep.equal(['https://rocket.chat', '//github.com/RocketChat']);
	});

	it('should return empty array for undefined or non-array input', () => {
		expect(extractUrlsFromMessageAST(undefined)).to.deep.equal([]);
		expect(extractUrlsFromMessageAST(null as any)).to.deep.equal([]);
		expect(extractUrlsFromMessageAST({} as any)).to.deep.equal([]);
	});

	it('should extract URLs from nested list items', () => {
		const md = [
			{
				type: 'UNORDERED_LIST',
				value: [
					{
						type: 'LIST_ITEM',
						value: [{ type: 'PLAIN_TEXT', value: 'Nested case' }],
						nested: [
							{
								type: 'UNORDERED_LIST',
								value: [
									{
										type: 'LIST_ITEM',
										value: [
											{
												type: 'LINK',
												value: {
													src: { type: 'PLAIN_TEXT', value: 'https://example.com' },
													label: [{ type: 'PLAIN_TEXT', value: 'https://example.com' }],
												},
											},
										],
									},
								],
							},
						],
					},
				],
			},
		];

		expect(extractUrlsFromMessageAST(md as any)).to.deep.equal(['https://example.com']);
	});
});

import { before, beforeEach, describe, it } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { confirmViewFiles } from './confirmViewFiles';

const mockConfirmTemporaryFile = sinon.stub();

const fileInput = (overrides: Record<string, unknown> = {}) => ({
	type: 'input',
	blockId: 'block',
	label: { type: 'plain_text', text: 'Files' },
	element: { type: 'file_input', actionId: 'files', ...overrides },
});

describe('confirmViewFiles', () => {
	before(() => {
		mockModel('Uploads', { confirmTemporaryFile: mockConfirmTemporaryFile });
	});
	beforeEach(() => {
		mockConfirmTemporaryFile.reset();
	});

	it('confirms the files listed in the state of a file_input, for the submitting user', async () => {
		await confirmViewFiles({ blocks: [fileInput()], state: { block: { files: ['a', 'b'] } } }, 'user');

		expect(mockConfirmTemporaryFile.args).to.deep.equal([
			['a', 'user'],
			['b', 'user'],
		]);
	});

	it('reads the block id from the element when it carries its own', async () => {
		await confirmViewFiles({ blocks: [fileInput({ blockId: 'own' })], state: { own: { files: ['a'] } } }, 'user');

		sinon.assert.calledWithExactly(mockConfirmTemporaryFile, 'a', 'user');
	});

	it('confirms each file once and ignores values that are not file ids', async () => {
		await confirmViewFiles({ blocks: [fileInput()], state: { block: { files: ['a', 'a', 7, null] } } }, 'user');

		expect(mockConfirmTemporaryFile.callCount).to.equal(1);
	});

	it('does not confirm more files than the element allows', async () => {
		await confirmViewFiles({ blocks: [fileInput({ max_files: 1 })], state: { block: { files: ['a', 'b'] } } }, 'user');

		expect(mockConfirmTemporaryFile.args).to.deep.equal([['a', 'user']]);
	});

	it('ignores state of elements that are not file inputs', async () => {
		const blocks = [{ type: 'input', blockId: 'block', element: { type: 'plain_text_input', actionId: 'files' } }];

		await confirmViewFiles({ blocks, state: { block: { files: ['a'] } } }, 'user');

		expect(mockConfirmTemporaryFile.called).to.be.false;
	});

	it('confirms nothing for a visitor', async () => {
		await confirmViewFiles({ blocks: [fileInput()], state: { block: { files: ['a'] } } }, undefined);

		expect(mockConfirmTemporaryFile.called).to.be.false;
	});

	it('confirms the files of file inputs nested in container, layout and conditional blocks', async () => {
		const blocks = [
			{ type: 'container', child_blocks: [fileInput({ actionId: 'one' })] },
			{ type: 'layout', rows: [{ items: [null, { block: fileInput({ actionId: 'two' }) }] }] },
			{ type: 'conditional', render: [{ type: 'container', child_blocks: [fileInput({ actionId: 'three' })] }] },
		];

		await confirmViewFiles({ blocks, state: { block: { one: ['a'], two: ['b'], three: ['c'] } } }, 'user');

		expect(mockConfirmTemporaryFile.args).to.deep.equal([
			['a', 'user'],
			['b', 'user'],
			['c', 'user'],
		]);
	});

	it('looks a nested file input without a block id up under the block id of its holder', async () => {
		const { blockId, ...nested } = fileInput();

		await confirmViewFiles(
			{ blocks: [{ type: 'container', blockId: 'holder', child_blocks: [nested] }], state: { holder: { files: ['a'] } } },
			'user',
		);

		expect(mockConfirmTemporaryFile.args).to.deep.equal([['a', 'user']]);
	});

	it('does not look under the block id of a conditional block, nor confirm files of a branch the web client does not draw', async () => {
		const { blockId, ...nested } = fileInput();
		const blocks = [
			{
				type: 'container',
				blockId: 'holder',
				child_blocks: [
					{ type: 'conditional', blockId: 'cond', render: [nested] },
					{ type: 'conditional', when: { engine: ['livechat'] }, render: [fileInput({ actionId: 'other' })] },
				],
			},
		];

		await confirmViewFiles({ blocks, state: { holder: { files: ['a'] }, cond: { files: ['b'] }, block: { other: ['c'] } } }, 'user');

		expect(mockConfirmTemporaryFile.args).to.deep.equal([['a', 'user']]);
	});
});

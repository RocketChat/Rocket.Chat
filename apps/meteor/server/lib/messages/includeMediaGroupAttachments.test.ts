import { before, describe, it } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { includeMediaGroupAttachments } from './includeMediaGroupAttachments';

describe('includeMediaGroupAttachments', () => {
	const findVisibleFilesByMediaGroupIds = sinon.stub();

	before(() => {
		mockModel('Messages', { findVisibleFilesByMediaGroupIds });
	});

	it('should add the attachments of the files to their main message only', async () => {
		findVisibleFilesByMediaGroupIds.withArgs(['main']).returns({
			toArray: async () => [
				{ mediaGroupId: 'main', attachments: [{ title: 'a' }] },
				{ mediaGroupId: 'main', attachments: [{ title: 'b' }] },
			],
		});

		const messages = [{ _id: 'main', mediaGroupType: 'album' }, { _id: 'text' }] as IMessage[];

		expect(await includeMediaGroupAttachments(messages)).to.deep.equal([
			{ _id: 'main', mediaGroupType: 'album', attachments: [{ title: 'a' }, { title: 'b' }] },
			{ _id: 'text' },
		]);
	});
});

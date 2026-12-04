import { describe, it } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { roomLastMessage } from './roomLastMessage';

const message = {
	_id: 'm1',
	rid: 'r1',
	ts: new Date(0),
	_updatedAt: new Date(0),
	u: { _id: 'u1', username: 'alice' },
	msg: 'the content',
	md: [],
	attachments: [{ text: 'quoted' }],
} as unknown as IMessage;

describe('roomLastMessage', () => {
	it('keeps an unlabelled message as it is', () => {
		expect(roomLastMessage(message)).to.equal(message);
	});

	it('keeps a labelled message without its content', () => {
		const securityLabel = { policyId: '1', classification: 2, categories: [] };
		const kept = roomLastMessage({ ...message, securityLabel });

		expect(kept.msg).to.equal('');
		expect(kept).to.not.have.property('md');
		expect(kept).to.not.have.property('attachments');
		expect(kept).to.include({ _id: 'm1', rid: 'r1' });
		expect(kept.securityLabel).to.deep.equal(securityLabel);
	});

	it('keeps no message when there is none', () => {
		expect(roomLastMessage(undefined)).to.equal(undefined);
	});
});

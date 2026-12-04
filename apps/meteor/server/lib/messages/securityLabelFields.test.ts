import { strict as assert } from 'node:assert';
import { after, before, beforeEach, describe, it } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import sinon from 'sinon';

import { applySecurityLabel, keepSecurityLabelOf } from './securityLabelFields';
import { labelNewMessage as labelNewMessageHook } from '../../hooks/messages/labelNewMessage';

const labelNewMessage = sinon.stub();

const sender = { _id: 'u1', username: 'ana' };
const secret = { policyId: '1.2', classification: 4, categories: [] };
const decided = {
	securityLabel: { ...secret, creationDateTime: new Date() },
	securityLabelMeta: { source: 'sender' as const, appliedBy: sender, appliedAt: new Date() },
	securityAccess: { policyId: '1.2', classification: 4, required: [], anyOf: [] },
};
const message = (fields: Partial<IMessage> = {}) => ({ _id: 'm1', rid: 'r1', msg: 'hi', ts: new Date(), u: sender, ...fields }) as IMessage;

let removePatch: () => void;

before(() => {
	removePatch = labelNewMessageHook.patch((_next, label, rid, from) => labelNewMessage(label, rid, from));
});

after(() => {
	removePatch();
});

describe('applySecurityLabel', () => {
	it('leaves every message unlabelled on CE', async () => {
		removePatch();
		try {
			const labelled = await applySecurityLabel(message({ securityLabel: secret, securityAccess: decided.securityAccess }), sender);
			assert.equal('securityLabel' in labelled, false);
			assert.equal('securityAccess' in labelled, false);
		} finally {
			removePatch = labelNewMessageHook.patch((_next, label, rid, from) => labelNewMessage(label, rid, from));
		}
	});

	beforeEach(() => {
		labelNewMessage.reset();
	});

	it('asks for the label of the message from the label its sender chose', async () => {
		labelNewMessage.resolves(decided);

		const labelled = await applySecurityLabel(message({ securityLabel: secret }), sender);

		assert.deepEqual(labelNewMessage.firstCall.args, [secret, 'r1', sender]);
		assert.deepEqual(labelled.securityLabel, decided.securityLabel);
		assert.deepEqual(labelled.securityAccess, decided.securityAccess);
	});

	it('drops the label fields a client or an app set when the message stays unlabelled', async () => {
		labelNewMessage.resolves({});

		const labelled = await applySecurityLabel(
			message({ securityLabel: secret, securityAccess: decided.securityAccess, securityLabelMeta: decided.securityLabelMeta }),
			sender,
		);

		assert.equal('securityLabel' in labelled, false);
		assert.equal('securityAccess' in labelled, false);
		assert.equal('securityLabelMeta' in labelled, false);
	});

	it('labels a message whatever its type', async () => {
		labelNewMessage.resolves(decided);

		const labelled = await applySecurityLabel(message({ t: 'e2e' }), sender);

		assert.equal(labelNewMessage.callCount, 1);
		assert.deepEqual(labelled.securityLabel, decided.securityLabel);
	});
});

describe('keepSecurityLabelOf', () => {
	it('keeps the label the message was sent with, whatever the edit carries', () => {
		const edited = keepSecurityLabelOf(message({ securityLabel: { ...secret, classification: 1 } }), decided);

		assert.deepEqual(edited.securityLabel, decided.securityLabel);
		assert.deepEqual(edited.securityAccess, decided.securityAccess);
	});

	it('keeps an unlabelled message unlabelled', () => {
		const edited = keepSecurityLabelOf(message({ securityLabel: secret, securityAccess: decided.securityAccess }), {});

		assert.equal('securityLabel' in edited, false);
		assert.equal('securityAccess' in edited, false);
	});
});

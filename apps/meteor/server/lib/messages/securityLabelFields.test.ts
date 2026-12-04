import { strict as assert } from 'node:assert';
import { after, before, beforeEach, describe, it } from 'node:test';

import type { IMessage, MessageQuoteAttachment } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import sinon from 'sinon';

import { applySecurityLabel, assertSecurityLabelEditAllowed, keepSecurityLabelOf, securityLabelFieldsOf } from './securityLabelFields';
import { checkMessageEdit as checkMessageEditHook, labelNewMessage as labelNewMessageHook } from '../../hooks/messages/labelNewMessage';

const labelNewMessage = sinon.stub();
const checkMessageEdit = sinon.stub();
const findVisibleByIds = sinon.stub();

const sender = { _id: 'u1', username: 'ana' };
const secret = { policyId: '1.2', classification: 4, categories: [] };
const decided = {
	securityLabel: { ...secret, creationDateTime: new Date() },
	securityLabelMeta: { source: 'sender' as const, appliedBy: sender, appliedAt: new Date() },
	securityAccess: { policyId: '1.2', classification: 4, required: [], anyOf: [] },
};
const message = (fields: Partial<IMessage> = {}) => ({ _id: 'm1', rid: 'r1', msg: 'hi', ts: new Date(), u: sender, ...fields }) as IMessage;
const quoteOf = (msgId: string): MessageQuoteAttachment => ({
	message_link: `https://chat.example/group/ops?msg=${msgId}`,
	text: 'quoted',
	author_name: 'ana',
	author_icon: '',
});

const patchLabelNewMessage = () =>
	labelNewMessageHook.patch((_next, label, rid, from, quoted) => labelNewMessage(label, rid, from, quoted));
let removePatch: () => void;
let removeEditPatch: () => void;

before(() => {
	mockModel('Messages', { findVisibleByIds });
	removePatch = patchLabelNewMessage();
	removeEditPatch = checkMessageEditHook.patch((_next, label, editorId, quoted) => checkMessageEdit(label, editorId, quoted));
});

after(() => {
	removePatch();
	removeEditPatch();
});

beforeEach(() => {
	findVisibleByIds.reset();
	findVisibleByIds.returns({ toArray: async () => [] });
});

describe('applySecurityLabel', () => {
	it('leaves every message unlabelled on CE', async () => {
		removePatch();
		try {
			const labelled = await applySecurityLabel(message({ securityLabel: secret, securityAccess: decided.securityAccess }), sender);
			assert.equal('securityLabel' in labelled, false);
			assert.equal('securityAccess' in labelled, false);
		} finally {
			removePatch = patchLabelNewMessage();
		}
	});

	it('refuses on CE a message quoting a labelled message', async () => {
		removePatch();
		findVisibleByIds.returns({ toArray: async () => [{ securityLabel: secret }] });
		try {
			await assert.rejects(applySecurityLabel(message({ attachments: [quoteOf('q1')] }), sender), {
				error: 'error-security-label-quote-not-allowed',
			});
		} finally {
			removePatch = patchLabelNewMessage();
		}
	});

	beforeEach(() => {
		labelNewMessage.reset();
	});

	it('asks for the label of the message from the label its sender chose', async () => {
		labelNewMessage.resolves(decided);

		const labelled = await applySecurityLabel(message({ securityLabel: secret }), sender);

		assert.deepEqual(labelNewMessage.firstCall.args, [secret, 'r1', sender, []]);
		assert.equal(findVisibleByIds.callCount, 0);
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

	it('passes the labels of the messages its quote attachments name, whatever else it links to', async () => {
		labelNewMessage.resolves(decided);
		findVisibleByIds.returns({ toArray: async () => [{ securityLabel: secret }, {}] });

		await applySecurityLabel(
			message({ attachments: [quoteOf('q1'), quoteOf('q2'), { title: 'a file' }, { ...quoteOf('x'), message_link: 'not a url' }] }),
			sender,
		);

		assert.deepEqual(findVisibleByIds.firstCall.args[0], ['q1', 'q2']);
		assert.deepEqual(labelNewMessage.firstCall.args[3], [secret]);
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

describe('assertSecurityLabelEditAllowed', () => {
	beforeEach(() => {
		checkMessageEdit.reset();
	});

	it('skips an unlabelled message without labelled quotes', async () => {
		findVisibleByIds.returns({ toArray: async () => [{}] });
		await assertSecurityLabelEditAllowed(message({ attachments: [quoteOf('q1')] }), sender);
		assert.equal(checkMessageEdit.callCount, 0);
	});

	it('checks the label of an edited message and the labels it now quotes', async () => {
		findVisibleByIds.returns({ toArray: async () => [{ securityLabel: secret }] });
		await assertSecurityLabelEditAllowed(message({ securityLabel: decided.securityLabel, attachments: [quoteOf('q1')] }), sender);
		assert.deepEqual(checkMessageEdit.firstCall.args, [decided.securityLabel, 'u1', [secret]]);
	});

	it('refuses on CE an edit of a labelled message', async () => {
		removeEditPatch();
		try {
			await assert.rejects(assertSecurityLabelEditAllowed(message({ securityLabel: decided.securityLabel }), sender), {
				error: 'error-security-labels-unavailable',
			});
		} finally {
			removeEditPatch = checkMessageEditHook.patch((_next, label, editorId, quoted) => checkMessageEdit(label, editorId, quoted));
		}
	});
});

describe('securityLabelFieldsOf', () => {
	it('copies the label of a message onto one that carries its content', () => {
		assert.deepEqual(securityLabelFieldsOf(decided), decided);
	});

	it('copies nothing from an unlabelled message', () => {
		assert.deepEqual(securityLabelFieldsOf({ securityAccess: decided.securityAccess }), {});
	});
});

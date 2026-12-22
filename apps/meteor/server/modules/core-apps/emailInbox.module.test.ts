import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { UiKitCoreAppBlockActionPayload } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { sendAttachmentActions } from '../../features/EmailInbox/uiKit';

const models = {
	Messages: { findOneById: sinon.stub(), setBlocksById: sinon.stub(), setBlocksByIdWhenActionPresent: sinon.stub() },
	Rooms: { findOneById: sinon.stub() },
};
const canAccessRoomIdAsync = sinon.stub();
const sendEmailAttachment = sinon.stub();
const notifyOnMessageChange = sinon.stub();

let EmailInboxModule: typeof import('./emailInbox.module').EmailInboxModule;

const user = { _id: 'uploader', username: 'uploader', language: 'en' };
const offerBlocks = [sendAttachmentActions({ fileMessageId: 'file', text: 'Send' })];

const payloadOf = (overrides: Partial<UiKitCoreAppBlockActionPayload> = {}) =>
	({
		type: 'blockAction',
		appId: 'email-inbox-core',
		actionId: 'send-attachment',
		triggerId: 'trigger',
		container: { type: 'message', id: 'offer' },
		payload: { blockId: 'forged', value: 'forged', appId: 'email-inbox-core' },
		message: 'offer',
		user,
		visitor: undefined,
		room: 'room',
		...overrides,
	}) as unknown as UiKitCoreAppBlockActionPayload;

describe('EmailInboxModule', () => {
	before(async () => {
		mock.module('../../features/EmailInbox/sendEmailAttachment', { exports: { sendEmailAttachment } });
		mock.module('../../lib/authorization/canAccessRoom', { exports: { canAccessRoomIdAsync } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnMessageChange } });
		mock.module('../../lib/i18n', { exports: { i18n: { t: (key: string, { lng }: { lng: string }) => `${key}:${lng}` } } });
		mock.module('../../settings', { exports: { settings: { get: () => 'pt-BR' } } });
		mockModel('Messages', models.Messages);
		mockModel('Rooms', models.Rooms);
		({ EmailInboxModule } = await import('./emailInbox.module'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		for (const stub of [
			...Object.values(models.Messages),
			...Object.values(models.Rooms),
			canAccessRoomIdAsync,
			sendEmailAttachment,
			notifyOnMessageChange,
		]) {
			stub.reset();
		}
		canAccessRoomIdAsync.resolves(true);
		models.Messages.findOneById.withArgs('offer').resolves({ rid: 'room', blocks: offerBlocks });
		models.Messages.findOneById.withArgs('file').resolves({ rid: 'room', u: { _id: 'uploader' } });
		models.Rooms.findOneById.resolves({ _id: 'room', open: true, servedBy: { _id: 'agent' } });
		models.Messages.setBlocksByIdWhenActionPresent.resolves(true);
		sendEmailAttachment.resolves(true);
	});

	const click = (overrides: Partial<UiKitCoreAppBlockActionPayload> = {}) => new EmailInboxModule().blockAction(payloadOf(overrides));

	it('should email the files of the message the stored button names, after taking the button', async () => {
		expect(await click()).to.equal(undefined);

		const [mid, action, blocks] = models.Messages.setBlocksByIdWhenActionPresent.firstCall.args;
		expect(mid).to.equal('offer');
		expect(action).to.deep.equal({ appId: 'email-inbox-core', actionId: 'send-attachment' });
		expect(blocks).to.deep.equal([{ type: 'context', elements: [{ type: 'mrkdwn', text: 'Sent_via_email:pt-BR' }] }]);
		expect(sendEmailAttachment.calledOnceWith('file', { rid: 'room', userId: 'uploader' })).to.be.true;
		sinon.assert.callOrder(models.Messages.setBlocksByIdWhenActionPresent, sendEmailAttachment);
		expect(notifyOnMessageChange.calledOnceWith({ id: 'offer' })).to.be.true;
	});

	it('should let the agent serving the room send them', async () => {
		await click({ user: { ...user, _id: 'agent' } } as never);

		expect(sendEmailAttachment.calledOnce).to.be.true;
	});

	it('should send nothing when the button was already taken', async () => {
		models.Messages.setBlocksByIdWhenActionPresent.resolves(false);

		await click();

		expect(sendEmailAttachment.called).to.be.false;
		expect(notifyOnMessageChange.called).to.be.false;
	});

	it('should give the offer back when nothing could be sent', async () => {
		sendEmailAttachment.resolves(false);

		await click();

		expect(models.Messages.setBlocksById.calledOnceWith('offer', offerBlocks)).to.be.true;
	});

	it('should give the offer back when sending throws, and let the error out', async () => {
		sendEmailAttachment.rejects(new Error('smtp down'));

		await expect(click()).to.be.rejectedWith('smtp down');

		expect(models.Messages.setBlocksById.calledOnceWith('offer', offerBlocks)).to.be.true;
	});

	describe('requests it refuses', () => {
		it('should keep the offer of a room that is closed', async () => {
			models.Rooms.findOneById.resolves({ _id: 'room', open: false, servedBy: { _id: 'agent' } });

			await click();

			expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
			expect(sendEmailAttachment.called).to.be.false;
		});

		for (const [name, overrides] of Object.entries<Partial<UiKitCoreAppBlockActionPayload>>({
			'a visitor, who has no user': { user: undefined },
			'a missing room': { room: undefined },
			'a missing message': { message: undefined },
			'a message id that is not a string': { message: { $ne: 'x' } as never },
			'another action': { actionId: 'reply' },
		})) {
			it(`should do nothing for ${name}`, async () => {
				expect(await click(overrides)).to.equal(undefined);
				expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
				expect(sendEmailAttachment.called).to.be.false;
			});
		}

		it('should do nothing for an offer of another room', async () => {
			expect(await click({ room: 'other' })).to.equal(undefined);
			expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
		});

		it('should do nothing for a user who cannot access the room', async () => {
			canAccessRoomIdAsync.resolves(false);

			await click();

			expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
		});

		it('should do nothing for a message without the button', async () => {
			models.Messages.findOneById.withArgs('offer').resolves({ rid: 'room', blocks: [] });

			await click();

			expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
		});

		it('should keep the offer when the files are not in the room of the offer', async () => {
			models.Messages.findOneById.withArgs('file').resolves({ rid: 'other', u: { _id: 'uploader' } });

			await click();

			expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
			expect(sendEmailAttachment.called).to.be.false;
		});

		it('should keep the offer for someone who neither sent the files nor serves the room', async () => {
			await click({ user: { ...user, _id: 'stranger' } } as never);

			expect(models.Messages.setBlocksByIdWhenActionPresent.called).to.be.false;
			expect(sendEmailAttachment.called).to.be.false;
		});
	});
});

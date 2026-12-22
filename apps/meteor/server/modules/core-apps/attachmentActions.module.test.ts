import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { UiKitCoreAppBlockActionPayload } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const messagesFindOneById = sinon.stub();
const roomsFindOneById = sinon.stub();
const canAccessRoomIdAsync = sinon.stub();
const executeSendMessage = sinon.stub();
const usersFindOneById = sinon.stub();
const slashRun = sinon.stub();
const commands: Record<string, unknown> = {};
const settingsGet = sinon.stub();

let AttachmentActionsModule: typeof import('./attachmentActions.module').AttachmentActionsModule;

const user = { _id: 'user', username: 'user' };

const payloadOf = (overrides: Partial<UiKitCoreAppBlockActionPayload> = {}) =>
	({
		type: 'blockAction',
		appId: 'attachment-actions-core',
		actionId: '0',
		triggerId: 'trigger',
		container: { type: 'message', id: 'mid' },
		payload: { blockId: '0', value: 'tampered', appId: 'attachment-actions-core' },
		message: 'mid',
		user,
		visitor: undefined,
		room: 'room',
		...overrides,
	}) as unknown as UiKitCoreAppBlockActionPayload;

describe('AttachmentActionsModule', () => {
	before(async () => {
		mock.module('../../lib/authorization/canAccessRoom', { exports: { canAccessRoomIdAsync } });
		mock.module('../../meteor-methods/messages/sendMessage', { exports: { executeSendMessage } });
		mock.module('../../lib/utils/slashCommand', { exports: { slashCommands: { commands, run: slashRun } } });
		mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
		mockModel('Users', { findOneById: usersFindOneById });
		mockModel('Messages', { findOneById: messagesFindOneById });
		mockModel('Rooms', { findOneById: roomsFindOneById });
		({ AttachmentActionsModule } = await import('./attachmentActions.module'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		for (const stub of [
			messagesFindOneById,
			roomsFindOneById,
			canAccessRoomIdAsync,
			executeSendMessage,
			usersFindOneById,
			slashRun,
			settingsGet,
		]) {
			stub.reset();
		}
		for (const key of Object.keys(commands)) {
			delete commands[key];
		}
		usersFindOneById.resolves({ _id: 'poster', roles: ['bot'] });
		canAccessRoomIdAsync.resolves(true);
		roomsFindOneById.resolves({ _id: 'room' });
	});

	const stored = (action: object, extra: object = {}) =>
		messagesFindOneById.withArgs('mid').resolves({
			rid: 'room',
			u: { _id: 'poster', username: 'poster' },
			attachments: [{ text: 'first' }, { actions: [{ type: 'button' }, action] }],
			...extra,
		});

	const click = (overrides: Partial<UiKitCoreAppBlockActionPayload> = {}) =>
		new AttachmentActionsModule().blockAction(payloadOf({ payload: { blockId: '1' } as never, actionId: '1', ...overrides }));

	const button = { type: 'button', text: 'Go', msg_in_chat_window: true };

	describe('processing types', () => {
		it('should send the text as the user, which is what a missing processing type means', async () => {
			stored({ ...button, msg: 'hello' });

			expect(await click()).to.equal(undefined);
			expect(executeSendMessage.calledOnceWith(user, { rid: 'room', msg: 'hello' })).to.be.true;
		});

		it('should send into the thread the click came from, not the one of the source message', async () => {
			stored({ ...button, msg: 'hello' }, { tmid: 'source-thread' });
			messagesFindOneById.withArgs('thread').resolves({ rid: 'room' });

			await click({ tmid: 'thread' });

			expect(executeSendMessage.firstCall.args[1]).to.deep.equal({ rid: 'room', msg: 'hello', tmid: 'thread' });
		});

		it('should not send into a thread of another room', async () => {
			stored({ ...button, msg: 'hello' });
			messagesFindOneById.withArgs('thread').resolves({ rid: 'other' });

			expect(await click({ tmid: 'thread' })).to.equal(undefined);
			expect(executeSendMessage.called).to.be.false;
		});

		describe('a message of a bot, an app or an integration', () => {
			it('should run a registered slash command as the user who clicked, in the room and thread of the click', async () => {
				stored({ ...button, msg: '/Invite  @ana ' });
				commands.invite = {};
				messagesFindOneById.withArgs('thread').resolves({ rid: 'room' });

				expect(await click({ tmid: 'thread' })).to.equal(undefined);

				const [call] = slashRun.firstCall.args;
				expect(call).to.include({ command: 'invite', params: '@ana', triggerId: 'trigger', userId: 'user' });
				expect(call.message).to.include({ rid: 'room', msg: '/Invite  @ana ', tmid: 'thread' });
				expect(executeSendMessage.called).to.be.false;
			});

			it('should send an unrecognized slash command as a message when the workspace allows it', async () => {
				stored({ ...button, msg: '/nothing here' });
				settingsGet.withArgs('Message_AllowUnrecognizedSlashCommand').returns(true);

				expect(await click()).to.equal(undefined);

				expect(executeSendMessage.calledOnceWith(user, { rid: 'room', msg: '/nothing here' })).to.be.true;
				expect(slashRun.called).to.be.false;
			});

			it('should put an unrecognized slash command in the composer when the workspace does not allow it', async () => {
				stored({ ...button, msg: '/nothing here' });
				settingsGet.withArgs('Message_AllowUnrecognizedSlashCommand').returns(false);

				expect(await click()).to.include({ type: 'composer.insert', text: '/nothing here', mode: 'replace' });
				expect(executeSendMessage.called).to.be.false;
				expect(slashRun.called).to.be.false;
			});
		});

		describe('who posted the message', () => {
			const trusted: [string, object | null, string][] = [
				['a user with the bot role', { roles: ['user', 'bot'] }, 'poster'],
				['a user with the app role', { roles: ['app'] }, 'poster'],
				['a user of type bot', { type: 'bot', roles: [] }, 'poster'],
				['a user of type app', { type: 'app', roles: [] }, 'poster'],
				['rocket.cat, whoever its roles are', { roles: [] }, 'rocket.cat'],
			];

			for (const [name, poster, id] of trusted) {
				it(`should act on the button of ${name}`, async () => {
					stored({ ...button, msg: 'hello' }, { u: { _id: id, username: id } });
					usersFindOneById.resolves(poster);

					expect(await click()).to.equal(undefined);
					expect(executeSendMessage.calledOnce).to.be.true;
				});
			}

			for (const [name, poster] of Object.entries<object | null>({
				'a user with only ordinary roles': { type: 'user', roles: ['user', 'admin'] },
				'a user without roles': {},
				'a user that no longer exists': null,
			})) {
				it(`should only fill the composer for the button of ${name}, plain text or slash`, async () => {
					usersFindOneById.resolves(poster);
					commands.invite = {};

					for (const msg of ['hello', '/invite @ana']) {
						stored({ ...button, msg });
						expect(await click()).to.include({ type: 'composer.insert', text: msg, mode: 'replace' });
					}

					expect(executeSendMessage.called).to.be.false;
					expect(slashRun.called).to.be.false;
				});
			}

			it('should not take the deprecated bot field of the message as proof of a bot', async () => {
				usersFindOneById.resolves({ roles: ['user'] });
				stored({ ...button, msg: 'hello' }, { bot: { i: 'integration' } });

				expect(await click()).to.include({ type: 'composer.insert' });
				expect(executeSendMessage.called).to.be.false;
			});
		});

		it('should put the text in the composer of an encrypted room, whoever posted the message', async () => {
			stored({ ...button, msg: 'secret' });
			roomsFindOneById.resolves({ _id: 'room', encrypted: true });

			expect(await click()).to.include({ type: 'composer.insert', text: 'secret', mode: 'replace' });
			expect(executeSendMessage.called).to.be.false;
		});

		it('should not run a slash command of a bot message in an encrypted room', async () => {
			stored({ ...button, msg: '/invite @ana' });
			commands.invite = {};
			roomsFindOneById.resolves({ _id: 'room', encrypted: true });

			expect(await click()).to.include({ type: 'composer.insert', text: '/invite @ana' });
			expect(slashRun.called).to.be.false;
		});

		it('should answer the composer with the interaction thread', async () => {
			stored({ ...button, msg: '/cmd' });
			messagesFindOneById.withArgs('thread').resolves({ rid: 'room' });

			expect(await click({ tmid: 'thread' })).to.include({ tmid: 'thread' });
		});

		it('should put the message in the composer to respond with a message', async () => {
			stored({ ...button, msg: 'draft', msg_processing_type: 'respondWithMessage' });

			expect(await click()).to.include({ type: 'composer.insert', text: 'draft', mode: 'replace' });
			expect(executeSendMessage.called).to.be.false;
		});

		it('should quote the message of the action to respond with a quoted message', async () => {
			stored({ ...button, msgId: 'quoted', msg_processing_type: 'respondWithQuotedMessage' });

			expect(await click()).to.include({ type: 'composer.quote', mid: 'quoted', rid: 'room' });
		});

		it('should do nothing without what the processing type needs', async () => {
			for (const action of [
				{ ...button },
				{ ...button, msg: 'x', msg_processing_type: 'respondWithQuotedMessage' },
				{ ...button, msg: 12, msg_processing_type: 'respondWithMessage' },
				{ ...button, msgId: 12, msg_processing_type: 'respondWithQuotedMessage' },
				{ ...button, msg: 'x', msg_processing_type: 'unknown' },
			]) {
				stored(action);
				expect(await click()).to.equal(undefined);
			}
			expect(executeSendMessage.called).to.be.false;
		});

		it('should do nothing for a link, which the client opens itself, or an action that stays out of the chat window', async () => {
			stored({ ...button, msg: 'hello', url: 'https://example.com' });
			expect(await click()).to.equal(undefined);

			stored({ ...button, msg: 'hello', msg_in_chat_window: false });
			expect(await click()).to.equal(undefined);

			expect(executeSendMessage.called).to.be.false;
		});
	});

	describe('tampered requests', () => {
		beforeEach(() =>
			stored(
				{ ...button, msg: 'hello' },
				{
					attachments: [{ text: 'first' }, { actions: [{ type: 'button' }, { ...button, msg: 'hello' }] }, { actions: 'not-a-list' }],
				},
			),
		);

		for (const [name, overrides] of Object.entries<Partial<UiKitCoreAppBlockActionPayload>>({
			'an attachment index out of range': { payload: { blockId: '5' } as never },
			'an action index out of range': { actionId: '9' },
			'a negative index': { actionId: '-1' },
			'a fractional index': { actionId: '1.5' },
			'an index with a sign or padding': { actionId: '+1' },
			'a non numeric index': { payload: { blockId: 'attachment-1' } as never },
			'a missing index': { actionId: '' },
			'a message of another room': { room: 'other' },
			'a missing message': { message: undefined },
			'a missing room': { room: undefined },
			'a message id that is not a string': { message: { $ne: 'x' } as never },
			'a visitor, who has no user': { user: undefined },
			'an actions property that is not a list': { payload: { blockId: '2' } as never },
		})) {
			it(`should do nothing for ${name}`, async () => {
				expect(await click(overrides)).to.equal(undefined);
				expect(executeSendMessage.called).to.be.false;
			});
		}

		it('should do nothing for an end-to-end encrypted message, whose attachments the client reads decrypted', async () => {
			stored({ ...button, msg: 'hello' }, { t: 'e2e' });
			expect(await click()).to.equal(undefined);

			stored({ ...button, msg: 'hello' }, { content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'x' } });
			expect(await click()).to.equal(undefined);

			expect(executeSendMessage.called).to.be.false;
		});

		it('should do nothing for an action the clients do not show', async () => {
			for (const action of [
				{ ...button, msg: 'x', type: 'link' },
				{ ...button, msg: 'x', text: undefined },
				{ ...button, msg: 'x', text: '' },
			]) {
				stored(action);
				expect(await click()).to.equal(undefined);
			}
			expect(executeSendMessage.called).to.be.false;
		});

		it('should do nothing for an attachment without actions', async () => {
			expect(await click({ payload: { blockId: '0' } as never })).to.equal(undefined);
		});

		it('should do nothing when the message does not exist', async () => {
			messagesFindOneById.withArgs('mid').resolves(null);

			expect(await click()).to.equal(undefined);
		});

		it('should do nothing for a user who cannot access the room', async () => {
			canAccessRoomIdAsync.resolves(false);

			expect(await click()).to.equal(undefined);
			expect(executeSendMessage.called).to.be.false;
		});
	});
});

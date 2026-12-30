import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockDatabase, mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type { sendMessage as sendMessageImpl } from './sendMessage';

describe('Matrix audience at message storage', () => {
	const user = { _id: 'user', username: 'alice' };
	const algorithm = 'm.megolm.v1.aes-sha2';
	const room = {
		_id: 'room',
		t: 'd',
		federated: true,
		federation: { version: 1, origin: 'rc1', mrid: '!dm:rc1', encryption: { algorithm } },
	};
	const message = { t: 'e2e', content: { algorithm, session_id: 'session', ciphertext: 'encrypted' } };
	const matrixDevice = { id: 'RC1', revision: '1'.repeat(64) };
	const matrixAudience = 'a'.repeat(64);
	const savedAt = new Date('2025-01-02T03:04:05.678Z');
	const insertOne = sinon.stub().callsFake(async (draft) => {
		const stored = draft._id ? draft : { _id: '0123456789abcdef01234567', ...draft };
		stored._updatedAt = savedAt;
		return { insertedId: stored._id };
	});
	const findOneById = sinon.stub();
	const findOneByFederationId = sinon.stub();
	const beforeSave = sinon.stub();
	const afterSave = sinon.stub();
	const appEvent = sinon.stub();
	const findPending = sinon.stub();
	const queue = sinon.stub();
	let currentAudience: string;
	let sendMessage: typeof sendMessageImpl;

	before(async () => {
		mockModel('Messages', { insertOne, findOneById, findOneByFederationId });
		mockModel('Uploads', { findMatrixMediaByMessageIds: () => ({ next: async () => null }) });
		mockModel('MatrixLocalSends', { insertOne: queue, findOneById: findPending, removeAdmission: sinon.stub() });
		mockDatabase({
			client: {
				withSession: (callback: (session: object) => unknown) => callback({ withTransaction: (run: () => unknown) => run() }),
			},
		});
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError, Message: { beforeSave } } });
		mock.module('@rocket.chat/apps', {
			exports: {
				Apps: { self: { isLoaded: () => true, triggerEvent: appEvent } },
				AppEvents: {
					IPreMessageSentPrevent: 'prevent',
					IPreMessageSentExtend: 'extend',
					IPreMessageSentModify: 'modify',
					IPostSystemMessageSent: 'system',
				},
			},
		});
		mock.module('../../settings', {
			exports: { settings: { get: (name: string) => (name === 'Federation_Service_Domain' ? 'rc1' : false) } },
		});
		mock.module('../../hooks/messages/afterSaveMessage', { exports: { afterSaveMessage: afterSave } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById: () => undefined } });
		mock.module('../uikit/reportInvalidBlocks', { exports: { reportInvalidBlocks: () => undefined } });
		mock.module('../authorization/hasPermission', { exports: {} });
		mock.module('../media/file-upload', { exports: {} });
		mock.module('../messaging/validateCustomMessageFields', { exports: {} });
		// Isolate the federation patch and storage dependencies to this suite.
		const { isCurrentMatrixAudience } = await import('./matrixEnvelope');
		isCurrentMatrixAudience.patch(async (_prev, _room, _username, _device, audience) => currentAudience === audience);
		({ sendMessage } = await import('./sendMessage'));
	});

	after(() => mock.restoreAll());

	it('refuses clear attachment metadata beside a Megolm envelope', async () => {
		const unsafe = { ...message, matrixMedia: { body: 'private name' } };
		await expect(sendMessage(user, unsafe, room, { matrixDevice, matrixAudience })).to.be.rejectedWith(ClientSafeError);
		expect(insertOne.called).to.equal(false);
	});

	beforeEach(() => {
		currentAudience = matrixAudience;
		insertOne.resetHistory();
		findOneById.reset();
		findOneByFederationId.reset();
		findPending.reset();
		queue.reset();
		afterSave.reset();
		appEvent.reset();
		beforeSave.reset();
		beforeSave.callsFake(({ message }) => message);
	});

	it('refuses clear and encrypted messages before Matrix has provisioned the room', async () => {
		for (const federation of [{ version: 1 }, { version: 1, encryption: { algorithm } }]) {
			const pending = { ...room, federation };
			await expect(sendMessage(user, { msg: 'clear' }, pending)).to.be.rejectedWith(ClientSafeError);
			await expect(sendMessage(user, { ...message }, pending, { matrixDevice, matrixAudience })).to.be.rejectedWith(ClientSafeError);
		}
		sinon.assert.notCalled(appEvent);
		sinon.assert.notCalled(insertOne);
		sinon.assert.notCalled(queue);
	});

	it('passes the stored timestamp to the room preview for an inbound encrypted message without a local ID', async () => {
		const remote = { _id: 'remote', username: 'bob', federated: true };
		const federation = { version: 1, eventId: '$remote', sender: '@bob:remote', originServerTs: 1735689600000 };
		await sendMessage(remote, { ...message, federation, ts: new Date(federation.originServerTs) }, { ...room, t: 'p' });

		sinon.assert.notCalled(findOneById);
		sinon.assert.calledOnce(afterSave);
		expect(afterSave.firstCall.args[0]._updatedAt).to.equal(savedAt);
		expect(afterSave.firstCall.args[0]._id).to.match(/^[a-f0-9]{24}$/);
	});

	it('preserves the client ID and stored timestamp in the room preview for a local encrypted message', async () => {
		await sendMessage(user, { ...message, _id: 'client-id' }, { ...room, t: 'p' }, { matrixDevice, matrixAudience });

		sinon.assert.calledOnceWithMatch(findOneById, 'client-id');
		sinon.assert.calledOnce(afterSave);
		expect(afterSave.firstCall.args[0]).to.include({ _id: 'client-id', _updatedAt: savedAt });
	});

	it('keeps inbound and outbound Matrix messages out of apps but delivers the original envelopes internally', async () => {
		await sendMessage(user, { ...message }, room, { matrixDevice, matrixAudience });
		await sendMessage({ ...user, federated: true }, { ...message, federation: { eventId: '$remote' } }, room);
		sinon.assert.notCalled(appEvent);
		expect(afterSave.getCalls().map(({ args }) => args[0].content)).to.deep.equal([message.content, message.content]);

		await sendMessage(user, { t: 'e2e', content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } }, { _id: 'native', t: 'd' });
		expect(appEvent.getCalls().map(({ args }) => args[0])).to.deep.equal(['prevent', 'extend', 'modify', 'system']);
	});

	it('does not claim a Matrix attachment on a native or incoming send, or accept a filename as an ID', async () => {
		const options = { matrixDevice, matrixAudience, matrixMediaId: '4'.repeat(32) };
		const native = { t: 'e2e', content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } };
		await expect(sendMessage(user, native, { _id: 'native', t: 'd' }, options)).to.be.rejectedWith(ClientSafeError);
		await expect(
			sendMessage({ ...user, federated: true }, { ...message, federation: { eventId: '$remote' } }, room, options),
		).to.be.rejectedWith(ClientSafeError);
		await expect(sendMessage(user, { ...message }, room, { ...options, matrixMediaId: 'video.webm' })).to.be.rejectedWith(ClientSafeError);
		sinon.assert.notCalled(insertOne);
	});

	it('rejects precomputed link previews and markdown before any message processing', async () => {
		for (const fields of [{ urls: [{ url: 'https://private.invalid' }] }, { md: [{ type: 'PLAIN_TEXT', value: 'private' }] }]) {
			await expect(sendMessage(user, { ...message, ...fields }, room, { matrixDevice, matrixAudience })).to.be.rejectedWith(
				ClientSafeError,
			);
		}
		sinon.assert.notCalled(beforeSave);
		sinon.assert.notCalled(insertOne);
	});

	describe('encrypted replies and threads', () => {
		const options = { matrixDevice, matrixAudience };
		const root = {
			...message,
			_id: 'root',
			rid: room._id,
			msg: '',
			federation: { version: 1, eventId: '$root', sender: '@bob:remote' },
		};
		const relation = {
			'rel_type': 'm.thread',
			'event_id': '$root',
			'is_falling_back': true,
			'm.in_reply_to': { event_id: '$root' },
		};
		const draft = (outer: object = relation) => ({
			...message,
			tmid: root._id,
			content: { ...message.content, 'm.relates_to': outer },
		});

		const quote = { 'm.in_reply_to': { event_id: '$root' } };
		const reply = (outer: object = quote) => ({ ...message, content: { ...message.content, 'm.relates_to': outer } });

		it('stores an ordinary Matrix reply as ciphertext on the main timeline, including replies to replies', async () => {
			for (const t of ['p', 'd']) {
				const thread = { ...draft({ ...relation, 'event_id': '$older', 'm.in_reply_to': { event_id: '$older' } }), tmid: 'older' };
				for (const target of [root, { ...root, ...reply({ 'm.in_reply_to': { event_id: '$older' } }) }, { ...root, ...thread }]) {
					findOneByFederationId.withArgs('$root').resolves(target);
					await sendMessage(user, reply(), { ...room, t }, options);
					const saved = insertOne.lastCall.args[0];
					expect(saved.msg).to.equal('');
					expect(saved.content).to.deep.equal(reply().content);
					expect(saved).not.to.have.property('tmid');
					expect(saved).not.to.have.property('attachments');
				}
			}
		});

		it('refuses unavailable, non-message and foreign local quote targets before admission', async () => {
			for (const target of [
				null,
				{ ...root, rid: 'other' },
				{ ...root, _hidden: true },
				{ ...root, private: true },
				{ ...root, t: 'rm' },
				{ ...root, msg: 'clear' },
				{ ...root, federation: { ...root.federation, eventId: '$elsewhere' } },
				{ ...root, federation: undefined },
				{ ...root, content: { ...root.content, ciphertext: '' } },
				{ ...root, ...reply({ rel_type: 'm.replace', event_id: '$edited' }) },
				{ ...root, ...reply({ rel_type: 'm.reference', event_id: '$verification' }) },
			]) {
				findOneByFederationId.withArgs('$root').resolves(target);
				await expect(sendMessage(user, reply(), room, options)).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.notCalled(insertOne);
			sinon.assert.notCalled(queue);
		});

		it('rejects mixed relations and clear reply metadata before hooks or storage', async () => {
			findOneByFederationId.withArgs('$root').resolves(root);
			for (const invalid of [
				reply({ ...quote, rel_type: 'm.in_reply_to' }),
				reply({ ...quote, event_id: '$root' }),
				reply({ ...quote, is_falling_back: false }),
				reply({ ...quote, body: 'clear' }),
				reply({ 'm.in_reply_to': { event_id: '$root', body: 'clear' } }),
				reply({ 'm.in_reply_to': { event_id: 'https://rc.test/?msg=root' } }),
				reply({ 'm.in_reply_to': {} }),
				{ ...reply(), content: { ...reply().content, formatted_body: 'clear' } },
				{ ...reply(), 'm.in_reply_to': quote['m.in_reply_to'] },
				{ ...reply(), attachments: [{ message_link: 'https://rc.test/?msg=root' }] },
				{ ...reply(), tmid: root._id },
			]) {
				await expect(sendMessage(user, { ...invalid }, room, options)).to.be.rejectedWith(ClientSafeError);
				await expect(
					sendMessage({ ...user, federated: true }, { ...invalid, federation: { eventId: '$remote' } }, room),
				).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.notCalled(beforeSave);
			sinon.assert.notCalled(insertOne);
		});

		it('keeps inbound rich replies if the quoted event is unavailable, without resolving it on the server', async () => {
			findOneById.withArgs(root._id).resolves(root);
			const missing = { 'm.in_reply_to': { event_id: '$missing' } };
			for (const incoming of [reply(missing), draft({ ...relation, ...missing, is_falling_back: false })]) {
				await sendMessage({ ...user, federated: true }, { ...incoming, federation: { eventId: '$remote' } }, room);
				expect(insertOne.lastCall.args[0].content).to.deep.equal(incoming.content);
			}
			sinon.assert.notCalled(findOneByFederationId);
		});

		it('supports an ordinary rich reply as root and an explicit quote of the root or another message in its thread', async () => {
			findOneById.withArgs(root._id).resolves({ ...root, ...reply({ 'm.in_reply_to': { event_id: '$older' } }) });
			const last = { ...root, ...draft(), _id: 'previous', federation: { ...root.federation, eventId: '$last' } };
			findOneByFederationId.withArgs('$last').resolves(last);
			const explicit = { ...relation, 'is_falling_back': false, 'm.in_reply_to': { event_id: '$last' } };
			for (const outer of [relation, { ...relation, is_falling_back: false }, explicit]) {
				await sendMessage(user, draft(outer), room, options);
				expect(insertOne.lastCall.args[0].content).to.deep.equal(draft(outer).content);
			}
			for (const target of [null, { ...last, rid: 'other' }, { ...last, tmid: 'different' }, { ...last, _hidden: true }]) {
				findOneByFederationId.withArgs('$last').resolves(target);
				await expect(sendMessage(user, draft(explicit), room, options)).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.calledThrice(insertOne);
		});

		it('persists a ciphertext-only thread in DMs and private channels, with native broadcast behavior', async () => {
			findOneById.withArgs(root._id).resolves(root);
			for (const t of ['p', 'd']) {
				await sendMessage(user, { ...draft(), tshow: true }, { ...room, t }, options);
				const saved = insertOne.lastCall.args[0];
				expect(saved).to.include({ tmid: root._id, tshow: true, msg: '' });
				expect(saved.content).to.deep.equal(draft().content);
			}
			sinon.assert.calledTwice(afterSave);
		});

		it('accepts an Element fallback to another reply in this thread, not another thread', async () => {
			findOneById.withArgs(root._id).resolves(root);
			const outer = { ...relation, 'm.in_reply_to': { event_id: '$last' } };
			const last = { ...root, ...draft(), _id: 'previous', federation: { ...root.federation, eventId: '$last' } };
			const incoming = () =>
				sendMessage(
					{ ...user, federated: true },
					{
						...draft(outer),
						federation: { eventId: '$incoming' },
					},
					room,
				);
			findOneByFederationId.withArgs('$last').resolves(last);
			await incoming();
			expect(insertOne.firstCall.args[0]).to.include({ tmid: 'root', msg: '' });
			for (const changes of [{ tmid: 'other' }, { rid: 'other' }, { _hidden: true }, { content: root.content }]) {
				findOneByFederationId.withArgs('$last').resolves({ ...last, ...changes });
				await expect(incoming()).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.calledOnce(insertOne);
		});

		it('accepts inbound threads without a fallback but requires a target and explicit flag on local sends', async () => {
			findOneById.withArgs(root._id).resolves(root);
			const bare = { rel_type: 'm.thread', event_id: '$root' };
			for (const outer of [bare, { ...bare, is_falling_back: false }, { ...bare, 'm.in_reply_to': { event_id: '$root' } }]) {
				await sendMessage({ ...user, federated: true }, { ...draft(outer), federation: { eventId: '$incoming' } }, room);
				expect(insertOne.lastCall.args[0]).to.include({ tmid: root._id, msg: '' });
				await expect(sendMessage(user, draft(outer), room, options)).to.be.rejectedWith(ClientSafeError);
			}
			for (const outer of [
				{ ...bare, is_falling_back: 'true' },
				{ ...bare, key: 'reaction' },
				{ ...bare, 'm.in_reply_to': {} },
			]) {
				await expect(
					sendMessage({ ...user, federated: true }, { ...draft(outer), federation: { eventId: '$in' } }, room),
				).to.be.rejectedWith(ClientSafeError);
			}
		});

		it('keeps an inbound reply outside a thread that has no encrypted root here, but never a local one', async () => {
			const incoming = (outer: object) => ({ ...draft(outer), tmid: undefined, federation: { eventId: '$incoming' } });
			const bare = { rel_type: 'm.thread', event_id: '$unknown' };
			await sendMessage({ ...user, federated: true }, incoming(bare), room);
			expect(insertOne.lastCall.args[0].tmid).to.equal(undefined);
			sinon.assert.calledOnce(insertOne);
			await expect(sendMessage(user, { ...draft(bare), tmid: undefined }, room, options)).to.be.rejectedWith(ClientSafeError);
			for (const outer of [
				{ ...bare, key: 'clear' },
				{ ...bare, event_id: 1 },
			]) {
				await expect(sendMessage({ ...user, federated: true }, incoming(outer), room)).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.calledOnce(insertOne);
		});

		it('rejects missing, hidden, mismatched, nested and cross-room roots on both paths', async () => {
			for (const parent of [
				null,
				{ ...root, _hidden: true },
				{ ...root, rid: 'other' },
				{ ...root, tmid: 'other' },
				{ ...root, federation: { ...root.federation, eventId: '$other' } },
				{ ...root, content: draft().content },
				{ ...root, t: 'rm' },
			]) {
				findOneById.withArgs(root._id).resolves(parent);
				await expect(sendMessage(user, draft(), room, options)).to.be.rejectedWith(ClientSafeError);
				await expect(sendMessage({ ...user, federated: true }, { ...draft(), federation: { eventId: '$in' } }, room)).to.be.rejectedWith(
					ClientSafeError,
				);
			}
			sinon.assert.notCalled(insertOne);
		});

		it('rejects Matrix bodies and relation sidecars outside the encrypted envelope', async () => {
			findOneById.withArgs(root._id).resolves(root);
			for (const sidecar of [
				{ body: 'clear' },
				{ formatted_body: 'clear' },
				{ 'm.new_content': { body: 'clear' } },
				{ 'm.relates_to': { rel_type: 'm.replace', event_id: '$other' } },
			]) {
				await expect(sendMessage(user, { ...draft(), ...sidecar }, room, options)).to.be.rejectedWith(ClientSafeError);
				await expect(
					sendMessage({ ...user, federated: true }, { ...draft(), ...sidecar, federation: { eventId: '$in' } }, room),
				).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.notCalled(insertOne);
		});

		it('refuses clear sidecars, forged fallback, missing or mixed relations', async () => {
			findOneById.withArgs(root._id).resolves(root);
			for (const fields of [
				{ ...draft(), tmid: undefined },
				{ ...message, tmid: root._id },
				{ ...draft(), msg: 'clear' },
				{ ...draft(), content: { ...draft().content, body: 'clear' } },
				draft({ ...relation, key: 'extra' }),
				draft({ ...relation, 'm.in_reply_to': { event_id: '$missing' } }),
				draft({ ...relation, 'm.in_reply_to': { event_id: '$root', body: 'clear' } }),
				draft({ ...relation, rel_type: 'm.replace' }),
				draft({ ...relation, is_falling_back: 'false' }),
				draft({ rel_type: 'm.reference', event_id: '$root' }),
				draft({ rel_type: 'm.replace', event_id: '$root' }),
			]) {
				await expect(sendMessage(user, fields, room, options)).to.be.rejectedWith(ClientSafeError);
			}
			sinon.assert.notCalled(insertOne);
			sinon.assert.notCalled(queue);
		});
	});

	it('accepts a DM verification reference but refuses extra clear fields or a channel reference', async () => {
		const reference = { rel_type: 'm.reference', event_id: '$requested' };
		const options = { matrixDevice, matrixAudience };
		const draft = (relation: object) => ({ ...message, content: { ...message.content, 'm.relates_to': relation } });
		await sendMessage(user, draft(reference), room, options);
		expect(insertOne.firstCall.args[0].content['m.relates_to']).to.deep.equal(reference);
		for (const relation of [
			{ ...reference, body: 'clear' },
			{ ...reference, rel_type: 'm.annotation' },
			{ ...reference, event_id: 'text' },
		]) {
			await expect(sendMessage(user, draft(relation), room, options)).to.be.rejectedWith(ClientSafeError);
		}
		await expect(sendMessage(user, draft(reference), { ...room, t: 'p' }, options)).to.be.rejectedWith(ClientSafeError);
		sinon.assert.calledOnce(insertOne);
	});

	it('never inserts replacements as standalone messages, including malformed edits and inbound fallthrough', async () => {
		const options = { matrixDevice, matrixAudience };
		const relation = { rel_type: 'm.replace', event_id: '$original' };
		const content = { ...message.content, 'm.relates_to': relation };
		for (const fields of [
			{ content },
			{ _id: 'edit', content, msg: 'clear' },
			{ _id: 'edit', content, fileUpload: { publicFilePath: '/private' } },
			{ _id: 'edit', content: { ...content, 'm.new_content': { body: 'clear' } } },
			{ _id: 'edit', content: { ...content, 'm.relates_to': { ...relation, body: 'clear' } } },
			{ _id: 'edit', content: { ...content, 'm.relates_to': { ...relation, event_id: 'invalid' } } },
		]) {
			await expect(sendMessage(user, { ...message, ...fields }, room, options)).to.be.rejectedWith(ClientSafeError);
		}
		await expect(
			sendMessage({ ...user, federated: true }, { ...message, content, federation: { eventId: '$edit' } }, room),
		).to.be.rejectedWith(ClientSafeError);
		sinon.assert.notCalled(insertOne);
		sinon.assert.notCalled(queue);
		sinon.assert.notCalled(afterSave);
	});

	it('stores current ciphertext without the audience proof', async () => {
		await sendMessage(user, { ...message }, room, { matrixDevice, matrixAudience });
		expect(insertOne.calledOnce).to.equal(true);
		expect(insertOne.firstCall.args[0].content).to.deep.equal(message.content);
		expect(insertOne.firstCall.args[0]).not.to.have.property('matrixAudience');
	});

	it('acknowledges durable pending work and exact replays without another send', async () => {
		const draft = { ...message, _id: 'message' };
		const options = { matrixDevice, matrixAudience };
		queue.callsFake(async (work) => findPending.resolves(work));
		afterSave.callsFake(async (saved) => {
			findOneById.resolves(saved);
			throw new Error('SDK unavailable');
		});
		const pending = await sendMessage(user, { ...draft }, room, options);
		expect(pending).to.include({ _id: draft._id, e2e: 'pending' });
		expect(pending.federation).to.equal(undefined);
		expect(await sendMessage(user, { ...draft }, room, options)).to.deep.equal(pending);
		sinon.assert.calledOnce(insertOne);
		sinon.assert.calledOnce(afterSave);
	});

	it('acknowledges an identical committed envelope after a lost response, not an ID collision', async () => {
		const draft = { ...message, _id: 'message' };
		const options = { matrixDevice, matrixAudience };
		const saved = {
			...draft,
			msg: '',
			u: user,
			rid: room._id,
			ts: new Date(),
			e2e: 'pending',
			federation: { version: 1, sender: '@alice:rc1', eventId: '$event', originServerTs: 123 },
		};
		findOneById.resolves(saved);
		currentAudience = 'changed';
		expect(await sendMessage(user, { ...draft }, room, options)).to.deep.equal(saved);
		await expect(sendMessage(user, { ...draft, content: { ...draft.content, ciphertext: 'other' } }, room, options)).to.be.rejectedWith(
			ClientSafeError,
		);
		await expect(sendMessage({ ...user, _id: 'other-user' }, { ...draft }, room, options)).to.be.rejectedWith(ClientSafeError);
		await expect(sendMessage(user, { ...draft }, { ...room, _id: 'other-room' }, options)).to.be.rejectedWith(ClientSafeError);
		sinon.assert.notCalled(insertOne);
		sinon.assert.notCalled(afterSave);
	});

	it('reports a rejected send, not an ID collision, after its draft and admission have been removed', async () => {
		afterSave.rejects(new Error('Rejected by Matrix'));
		findOneById.resolves(null);
		findPending.resolves(null);
		await expect(sendMessage(user, { ...message, _id: 'message' }, room, { matrixDevice, matrixAudience }))
			.to.be.rejectedWith(ClientSafeError, /message was not sent/i)
			.and.eventually.have.property('error', 'error-not-allowed');
	});

	it('rejects a cancelled draft even when the local ciphertext still exists', async () => {
		const draft = { ...message, _id: 'message' };
		findOneById.resolves({ ...draft, msg: '', u: user, rid: room._id, ts: new Date(), e2e: 'pending' });
		findPending.resolves(null);
		await expect(sendMessage(user, { ...draft }, room, { matrixDevice, matrixAudience })).to.be.rejectedWith(ClientSafeError);
	});

	it('refuses a stale audience after a pre-save hook even when the device revision still matches', async () => {
		beforeSave.callsFake(({ message }) => {
			currentAudience = 'b'.repeat(64);
			return message;
		});
		await expect(sendMessage(user, { ...message }, room, { matrixDevice, matrixAudience })).to.be.rejectedWith(ClientSafeError);
		expect(insertOne.called).to.equal(false);
	});

	it('refuses audience changes during the duplicate check for a client-assigned message ID', async () => {
		findOneById.callsFake(async () => {
			currentAudience = 'c'.repeat(64);
			return null;
		});
		await expect(sendMessage(user, { ...message, _id: 'client-id' }, room, { matrixDevice, matrixAudience })).to.be.rejectedWith(
			ClientSafeError,
		);
		expect(insertOne.called).to.equal(false);
	});

	it('refuses encrypted sends with no audience', async () => {
		await expect(sendMessage(user, { ...message }, room, { matrixDevice })).to.be.rejectedWith(ClientSafeError);
		expect(insertOne.called).to.equal(false);
	});
});

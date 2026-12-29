import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { buildDirectCall, buildGroupCall, buildMember, commonServiceStubs, providerCapabilities, resetAll } from './testHarness';

/**
 * What the call's own message in the room carries as text.
 *
 * Nothing renders it there — a message with blocks renders those — so the only reader is whatever names a
 * thread: the room's thread list, the thread's header, the notification a reply sends. That is the whole point
 * of it. Where the call's chat is *not* a thread there is nothing to name, and the message stays as it was, so
 * these cases are as much about when the text is absent as when it is there.
 */

/** Flipped per case, since the answer turns on the two persistent-chat settings. */
let settingsValues: Record<string, unknown> = {};

const sendMessageStub = sinon.stub().resolves({ _id: 'msg1' });

let VideoConfService: any;

/** The record the service handed to `sendMessage`, which is the thing under test. */
const sentRecord = () => sendMessageStub.firstCall.args[1] as { t: string; msg: string; blocks: unknown[] };

describe('VideoConfService: the call message that names a thread', () => {
	before(async () => {
		const stubs: Record<string, Record<string, unknown>> = {
			...commonServiceStubs,
			'../../lib/messages/sendMessage': { sendMessage: sendMessageStub },
			'../../settings': { settings: { get: (key: string) => settingsValues[key] } },
		};
		for (const [specifier, exports] of Object.entries(stubs)) {
			mock.module(specifier, { exports });
		}
		({ VideoConfService } = await import('./service'));
		mock.restoreAll();
	});

	let service: any;

	before(() => {
		mockModel('Users', {
			findOneById: sinon.stub().resolves({ _id: 'creator', username: 'creator.user', name: 'Creator User' }),
		});
		mockModel('Rooms', {
			findOneById: sinon.stub().resolves({ _id: 'room1', t: 'c', name: 'general', fname: 'general' }),
		});
	});

	beforeEach(() => {
		service = new VideoConfService();
		// Persistent chat on and in thread mode, which is what makes the call's message a thread parent. Each case
		// below takes one of these answers away.
		//
		// The window is part of "thread mode" rather than incidental to it: without it the mode answers
		// `main_room` whatever the setting says, because a thread off the call message is what the call window's
		// chat panel is built around and nothing else reads one.
		settingsValues = {
			VideoConf_Enable_Persistent_Chat: true,
			VideoConf_Conference_Window_Enabled: true,
			VideoConf_Persistent_Chat_Mode: 'thread',
			Discussion_enabled: true,
		};
		providerCapabilities.current = { embedded: true, persistentChat: true };
		resetAll(sendMessageStub);
	});

	it('carries the call name, so the thread is listed under it', async () => {
		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })], { title: 'Sprint planning' }));

		expect(sentRecord().msg).to.equal('Sprint planning');
	});

	// The blocks are what the room shows, and they are still the whole of what it shows.
	it('changes nothing else about the message', async () => {
		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })]));

		expect(sentRecord().t).to.equal('videoconf');
		expect(sentRecord().blocks).to.have.lengthOf(1);
	});

	// Not the provider's business: the thread hangs off this message and is read in our own call window, so a
	// provider that keeps no chat of its own still gets a named thread. Kept as a case because the name used to
	// depend on that capability, and thread mode consequently did nothing for a Jitsi call.
	it('carries the name for a provider that keeps no chat of its own', async () => {
		providerCapabilities.current = { embedded: true };

		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })], { title: 'Sprint planning' }));

		expect(sentRecord().msg).to.equal('Sprint planning');
	});

	// The cases below have no thread for the title to name, and fall back to the generic name rather than to an
	// empty `msg` — which is what made a new conference arrive as an empty notification (#41156).

	// With the window off, `getPersistentChatMode` answers `main_room` whatever the mode is set to, so there is no
	// thread and nothing for the call's own name to be the name of — the same path as the case below it, reached
	// by turning the feature off rather than by choosing a mode.
	it('falls back to the generic name while the call window is off', async () => {
		settingsValues.VideoConf_Conference_Window_Enabled = false;

		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })], { title: 'Sprint planning' }));

		expect(sentRecord().msg).to.equal('Video_Conference');
	});

	// In main-room mode the chat is the room itself and no thread is opened, so there is nothing to name.
	it('falls back to the generic name when the chat is not a thread', async () => {
		settingsValues.VideoConf_Persistent_Chat_Mode = 'main_room';

		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })], { title: 'Sprint planning' }));

		expect(sentRecord().msg).to.equal('Video_Conference');
	});

	it('falls back to the generic name when persistent chat is off entirely', async () => {
		settingsValues.VideoConf_Enable_Persistent_Chat = false;

		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })], { title: 'Sprint planning' }));

		expect(sentRecord().msg).to.equal('Video_Conference');
	});

	// A direct call is named after the other person rather than being given a name, so there is none to borrow.
	it('falls back to the generic name for a direct call', async () => {
		await service.createMessage(buildDirectCall([buildMember({ _id: 'creator' })]));

		expect(sentRecord().msg).to.equal('Video_Conference');
	});

	it('falls back to the generic name for a group call nobody named', async () => {
		await service.createMessage(buildGroupCall([buildMember({ _id: 'creator' })], { title: '   ' }));

		expect(sentRecord().msg).to.equal('Video_Conference');
	});

	// The message of a federated call stays on this server, so its chat is the room and there is no thread to name.
	it('falls back to the generic name for a federated call', async () => {
		await service.createMessage(
			buildGroupCall([buildMember({ _id: 'creator' })], {
				title: 'Sprint planning',
				federation: { mrid: '!room:remote', slotId: 'm.call#ROOM' },
			}),
		);

		expect(sentRecord().msg).to.equal('Video_Conference');
	});
});

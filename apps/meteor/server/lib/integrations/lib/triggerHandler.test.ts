import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IOutgoingIntegration, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { Response } from 'node-fetch';
import sinon from 'sinon';

import { makeHistory, makeIntegration, makeMessage, makeRoom, makeUser } from '../../../../tests/mocks/utils/outgoingIntegration';

let clock: sinon.SinonFakeTimers;
const serverFetch = sinon.stub<
	Parameters<typeof import('@rocket.chat/server-fetch').serverFetch>,
	ReturnType<typeof import('@rocket.chat/server-fetch').serverFetch>
>();
let sharedTriggerHandler: typeof import('./triggerHandler').triggerHandler;
const updateHistory = sinon.stub<
	Parameters<typeof import('./updateHistory').updateHistory>,
	ReturnType<typeof import('./updateHistory').updateHistory>
>();
const settings = { get: sinon.stub<[string], unknown>() };
const processWebhookMessage = sinon.stub<
	Parameters<typeof import('../../messages/processWebhookMessage').processWebhookMessage>,
	ReturnType<typeof import('../../messages/processWebhookMessage').processWebhookMessage>
>();
const notifyOnIntegrationChangedById = sinon.stub<
	Parameters<typeof import('../../notifyListener').notifyOnIntegrationChangedById>,
	ReturnType<typeof import('../../notifyListener').notifyOnIntegrationChangedById>
>();
const getRoomByNameOrIdWithOptionToJoin = sinon.stub<
	Parameters<typeof import('../../rooms/getRoomByNameOrIdWithOptionToJoin').getRoomByNameOrIdWithOptionToJoin>,
	ReturnType<typeof import('../../rooms/getRoomByNameOrIdWithOptionToJoin').getRoomByNameOrIdWithOptionToJoin>
>();

const integrationsModel = { updateOne: sinon.stub() };
const usersModel = {
	findOneByUsernameIgnoringCase: sinon.stub<[string], Promise<IUser | null>>(),
	findOneById: sinon.stub<[string], Promise<unknown>>(),
};
const roomsModel = { findOneById: sinon.stub<[string], Promise<unknown>>() };
const messagesModel = { findOneById: sinon.stub<[string], Promise<unknown>>() };

const SITE_URL = 'https://rocket.example';

// executeTriggerUrl never awaits its fetch(...).then(...) chain, so tests must drain it explicitly.
const settle = async () => {
	for (let i = 0; i < 20; i++) {
		await new Promise((resolve) => setImmediate(resolve));
	}
};

let triggerHandler: typeof sharedTriggerHandler;
let engine: Record<'prepareOutgoingRequest' | 'processOutgoingResponse', sinon.SinonStub>;

describe('triggerHandler', () => {
	before(async () => {
		mock.module('@rocket.chat/server-fetch', { exports: { serverFetch } });
		mock.module('./isolated-vm/isolated-vm', {
			exports: {
				IsolatedVMScriptEngine: class {
					public prepareOutgoingRequest = sinon.stub();

					public processOutgoingResponse = sinon.stub();
				},
			},
		});
		mock.module('./updateHistory', { exports: { updateHistory } });
		mock.module('../../../settings', { exports: { settings } });
		mock.module('../../messages/processWebhookMessage', { exports: { processWebhookMessage } });
		mock.module('../../notifyListener', { exports: { notifyOnIntegrationChangedById } });
		mock.module('../../rooms/getRoomByNameOrIdWithOptionToJoin', { exports: { getRoomByNameOrIdWithOptionToJoin } });
		mockModel('Integrations', integrationsModel);
		mockModel('Users', usersModel);
		mockModel('Rooms', roomsModel);
		mockModel('Messages', messagesModel);
		({ triggerHandler: sharedTriggerHandler } = await import('./triggerHandler'));
	});
	after(() => mock.restoreAll());
	beforeEach(() => {
		[
			serverFetch,
			updateHistory,
			settings.get,
			processWebhookMessage,
			notifyOnIntegrationChangedById,
			getRoomByNameOrIdWithOptionToJoin,
			integrationsModel.updateOne,
			usersModel.findOneByUsernameIgnoringCase,
			usersModel.findOneById,
			roomsModel.findOneById,
			messagesModel.findOneById,
		].forEach((stub) => stub.reset());
		// setImmediate must stay real for settle() to drain that chain while retries control setTimeout.
		clock = sinon.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });

		triggerHandler = new (sharedTriggerHandler.constructor as new () => typeof sharedTriggerHandler)();
		engine = triggerHandler.getEngine(undefined) as unknown as typeof engine;

		settings.get.callsFake((key: string) => (key === 'Site_Url' ? SITE_URL : undefined));
		usersModel.findOneByUsernameIgnoringCase.resolves(makeUser({ _id: 'bot-user', username: 'rocket.cat' }));
		processWebhookMessage.resolves([{ channel: '#room-1', message: { _id: 'sent-1' } }] as any);
		engine.prepareOutgoingRequest.callsFake(async ({ url, data }) => ({
			params: {},
			method: 'POST',
			url,
			data,
			auth: undefined,
			headers: { 'User-Agent': 'rocket.chat-test' },
		}));
		serverFetch.callsFake(async () => new Response('{"text":"from webhook"}', { headers: { 'Content-Type': 'application/json' } }));
	});

	afterEach(() => {
		clock.restore();
	});

	const historySteps = () => updateHistory.args.map(([arg]) => arg.step);
	const historyCall = (step: string) => updateHistory.args.map(([arg]) => arg).find((arg) => arg.step === step);
	const fetchedUrls = () => serverFetch.args.map(([url]) => url);
	const fetchOptions = (call = 0) => serverFetch.args[call][1] as Record<string, any>;

	const integrationOn = (id: string, channel: string, overrides: Partial<IOutgoingIntegration> = {}) =>
		makeIntegration({ _id: id, urls: [`https://hooks.example/${id}`], channel: [channel], ...overrides });

	const register = (overrides: Partial<IOutgoingIntegration> = {}) => {
		const integration = makeIntegration(overrides);
		triggerHandler.addIntegration(integration);
		return integration;
	};

	const runUrl = async (integration: IOutgoingIntegration, args: Record<string, any> = {}, tries = 0) => {
		await triggerHandler.executeTriggerUrl(
			'https://hooks.example/one',
			integration,
			{ event: 'sendMessage', message: makeMessage(), room: makeRoom(), ...args },
			tries,
		);
		await settle();
	};

	const mapped = (args: Parameters<typeof sharedTriggerHandler.mapEventArgsToData>[1]) => {
		const data: Record<string, any> = { token: 'tok', bot: false };
		triggerHandler.mapEventArgsToData(data as any, args);
		return data;
	};

	describe('addIntegration', () => {
		// Private groups and DMs belong to no channel bucket, so only __any can explain these runs.
		it('runs an integration whose event does not use channels in any room', async () => {
			triggerHandler.addIntegration(makeIntegration({ event: 'roomArchived', channel: ['#somewhere-else'] }));

			await triggerHandler.executeTriggers('roomArchived', makeRoom({ _id: 'unrelated', name: 'unrelated', t: 'p' }), makeUser());
			await triggerHandler.executeTriggers('roomArchived', makeRoom({ _id: 'dm-1', t: 'd', name: undefined }), makeUser());
			await settle();

			expect(serverFetch.callCount).to.equal(2);
		});

		it('registers an integration without channels on public channels only', async () => {
			triggerHandler.addIntegration(makeIntegration({ channel: [] }));

			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'c', _id: 'public-1', name: 'public-1' }));
			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'p', _id: 'private-1', name: 'private-1' }));
			await settle();

			expect(serverFetch.callCount).to.equal(1);
		});

		it('registers an integration under each configured channel only', async () => {
			triggerHandler.addIntegration(integrationOn('list', '#alpha', { channel: ['#alpha', '#beta'] }));
			triggerHandler.addIntegration(integrationOn('string', '#gamma', { channel: '#gamma' as unknown as string[] }));

			for (const name of ['alpha', 'beta', 'gamma', 'zulu']) {
				await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'c', _id: `r-${name}`, name }));
			}
			await settle();

			expect(fetchedUrls()).to.deep.equal(['https://hooks.example/list', 'https://hooks.example/list', 'https://hooks.example/string']);
		});
	});

	describe('removeIntegration', () => {
		it('removes an integration from every channel it was registered on, leaving the others', async () => {
			const removed = integrationOn('removed', '#alpha', { channel: ['#alpha', '#beta'] });
			triggerHandler.addIntegration(integrationOn('kept', '#alpha'));
			triggerHandler.addIntegration(removed);
			triggerHandler.removeIntegration(removed);

			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'c', _id: 'r-a', name: 'alpha' }));
			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'c', _id: 'r-b', name: 'beta' }));
			await settle();

			expect(fetchedUrls()).to.deep.equal(['https://hooks.example/kept']);
			expect(triggerHandler.isTriggerEnabled(removed)).to.equal(false);
		});
	});

	describe('trigger selection', () => {
		it('selects direct-message integrations by global bucket, participant id and recipient username, excluding the sender', async () => {
			triggerHandler.addIntegration(integrationOn('global', 'all_direct_messages'));
			triggerHandler.addIntegration(integrationOn('uid', '@user-2'));
			triggerHandler.addIntegration(integrationOn('recipient', '@recipient'));
			triggerHandler.addIntegration(integrationOn('sender', '@sender'));
			triggerHandler.addIntegration(integrationOn('stranger', '@stranger'));

			await triggerHandler.executeTriggers(
				'sendMessage',
				makeMessage({ u: { _id: 'user-1', username: 'sender' } }),
				makeRoom({ t: 'd', _id: 'dm-1', name: undefined, uids: ['user-1', 'user-2'], usernames: ['sender', 'recipient'] }),
			);
			await settle();

			expect(fetchedUrls().sort()).to.deep.equal([
				'https://hooks.example/global',
				'https://hooks.example/recipient',
				'https://hooks.example/uid',
			]);
		});

		it('selects public-channel integrations by global bucket, room id and room name, once each', async () => {
			triggerHandler.addIntegration(integrationOn('global', 'all_public_channels'));
			triggerHandler.addIntegration(integrationOn('id', '#room-1'));
			triggerHandler.addIntegration(integrationOn('name', '#general'));
			triggerHandler.addIntegration(integrationOn('every-bucket', '', { channel: ['all_public_channels', '#room-1', '#general'] }));
			triggerHandler.addIntegration(integrationOn('private', 'all_private_groups'));

			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'c', _id: 'room-1', name: 'general' }));
			await settle();

			expect(fetchedUrls().sort()).to.deep.equal([
				'https://hooks.example/every-bucket',
				'https://hooks.example/global',
				'https://hooks.example/id',
				'https://hooks.example/name',
			]);
		});

		it('selects private-group integrations by global bucket, room id and room name', async () => {
			triggerHandler.addIntegration(integrationOn('global', 'all_private_groups'));
			triggerHandler.addIntegration(integrationOn('id', '#group-1'));
			triggerHandler.addIntegration(integrationOn('name', '#secret'));
			triggerHandler.addIntegration(integrationOn('public', 'all_public_channels'));

			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom({ t: 'p', _id: 'group-1', name: 'secret' }));
			await settle();

			expect(fetchedUrls().sort()).to.deep.equal([
				'https://hooks.example/global',
				'https://hooks.example/id',
				'https://hooks.example/name',
			]);
		});
	});

	describe('executeTriggers', () => {
		it('executes only enabled integrations whose event matches, once per configured url', async () => {
			triggerHandler.addIntegration(makeIntegration({ _id: 'match', urls: ['https://hooks.example/a', 'https://hooks.example/b'] }));
			triggerHandler.addIntegration(integrationOn('disabled', 'all_public_channels', { enabled: false }));
			triggerHandler.addIntegration(integrationOn('other-event', 'all_public_channels', { event: 'fileUploaded' }));

			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom());
			await settle();

			expect(fetchedUrls()).to.deep.equal(['https://hooks.example/a', 'https://hooks.example/b']);
		});

		it('does nothing for an integration without urls', async () => {
			triggerHandler.addIntegration(makeIntegration({ urls: undefined }));

			await triggerHandler.executeTriggers('sendMessage', makeMessage(), makeRoom());
			await settle();

			expect(serverFetch.called).to.be.false;
			expect(updateHistory.called).to.be.false;
		});
	});

	describe('eventNameArgumentsToObject', () => {
		it('converts the arguments of every supported event', () => {
			const message = makeMessage();
			const room = makeRoom();
			const user = makeUser();

			expect(triggerHandler.eventNameArgumentsToObject('sendMessage', message, room)).to.deep.equal({
				event: 'sendMessage',
				message,
				room,
			});
			expect(triggerHandler.eventNameArgumentsToObject('fileUploaded', { user, room, message })).to.deep.equal({
				event: 'fileUploaded',
				message,
				room,
				user,
			});
			expect(triggerHandler.eventNameArgumentsToObject('roomArchived', room, user)).to.deep.equal({ event: 'roomArchived', room, user });
			expect(triggerHandler.eventNameArgumentsToObject('roomCreated', user, room)).to.deep.equal({
				event: 'roomCreated',
				owner: user,
				room,
			});
			expect(triggerHandler.eventNameArgumentsToObject('roomJoined', user, room)).to.deep.equal({ event: 'roomJoined', user, room });
			expect(triggerHandler.eventNameArgumentsToObject('roomLeft', { user }, room)).to.deep.equal({ event: 'roomLeft', user, room });
			expect(triggerHandler.eventNameArgumentsToObject('userCreated', user)).to.deep.equal({ event: 'userCreated', user });
		});

		it('drops context when arguments are missing and discards unsupported events', () => {
			expect(triggerHandler.eventNameArgumentsToObject('sendMessage', makeMessage())).to.deep.equal({ event: 'sendMessage' });
			expect(triggerHandler.eventNameArgumentsToObject('roomCreated', makeUser())).to.deep.equal({ event: 'roomCreated' });
			expect(triggerHandler.eventNameArgumentsToObject('userCreated')).to.deep.equal({ event: 'userCreated' });
			expect(triggerHandler.eventNameArgumentsToObject('somethingElse', makeMessage(), makeRoom())).to.deep.equal({ event: undefined });
		});
	});

	describe('mapEventArgsToData', () => {
		it('maps the sendMessage payload without optional fields the message lacks', () => {
			const message = makeMessage({ msg: 'hi there' });

			const data = mapped({ event: 'sendMessage', message, room: makeRoom() });

			expect(data).to.deep.equal({
				token: 'tok',
				bot: false,
				channel_id: 'room-1',
				channel_name: 'general',
				message_id: 'message-1',
				timestamp: message.ts,
				user_id: 'user-1',
				user_name: 'sender',
				text: 'hi there',
				siteUrl: SITE_URL,
			});
		});

		it('maps alias, bot, edited and thread fields when the message has them', () => {
			const message = makeMessage({
				alias: 'Alias Name',
				bot: { i: 'other' },
				editedAt: new Date('2024-01-03T00:00:00.000Z'),
				tmid: 'thread-1',
			});

			sinon.assert.match(mapped({ event: 'sendMessage', message, room: makeRoom() }), {
				alias: 'Alias Name',
				bot: true,
				isEdited: true,
				tmid: 'thread-1',
			});
		});

		it('maps the fileUploaded payload', () => {
			const room = makeRoom();
			const message = makeMessage({ msg: 'a file', alias: 'Uploader', bot: { i: 'x' } });
			const user = makeUser();

			const data = mapped({ event: 'fileUploaded', message, room, user });

			sinon.assert.match(data, {
				channel_id: 'room-1',
				channel_name: 'general',
				message_id: 'message-1',
				timestamp: message.ts,
				user_id: 'user-1',
				user_name: 'sender',
				text: 'a file',
				user,
				room,
				message,
				alias: 'Uploader',
				bot: true,
			});
			expect(data).to.not.have.property('siteUrl');
		});

		it('maps the roomCreated payload from the owner', () => {
			const room = makeRoom();
			const owner = makeUser({ _id: 'owner-9', username: 'creator' });

			sinon.assert.match(mapped({ event: 'roomCreated', room, owner }), {
				channel_id: 'room-1',
				channel_name: 'general',
				timestamp: room.ts,
				user_id: 'owner-9',
				user_name: 'creator',
				owner,
				room,
			});
		});

		it('maps room event payloads from the user', () => {
			const room = makeRoom();
			const user = makeUser({ _id: 'user-7', username: 'joiner' });

			for (const event of ['roomArchived', 'roomJoined', 'roomLeft'] as const) {
				const data = mapped({ event, room, user });

				sinon.assert.match(data, {
					channel_id: 'room-1',
					channel_name: 'general',
					user_id: 'user-7',
					user_name: 'joiner',
					user,
					room,
					bot: false,
				});
				expect(data.timestamp).to.be.instanceOf(Date);
			}
		});

		it('maps the userCreated payload', () => {
			const user = makeUser({ _id: 'user-7', username: 'newbie' });

			const data = mapped({ event: 'userCreated', user });

			sinon.assert.match(data, { timestamp: user.createdAt, user_id: 'user-7', user_name: 'newbie', user });
			expect(data).to.not.have.property('channel_id');
		});

		it('flags bot users on room and user events', () => {
			const bot = makeUser({ type: 'bot' });

			expect(mapped({ event: 'roomJoined', room: makeRoom(), user: bot }).bot).to.equal(true);
			expect(mapped({ event: 'userCreated', user: bot }).bot).to.equal(true);
		});

		it('strips the services field from the user and owner before they reach the payload', () => {
			const services = { password: { bcrypt: 'super-secret-hash' } };
			const plainUser = makeUser();

			const withUser = mapped({
				event: 'fileUploaded',
				message: makeMessage(),
				room: makeRoom(),
				user: { ...makeUser(), services } as IUser,
			});
			const withOwner = mapped({
				event: 'roomCreated',
				room: makeRoom(),
				owner: { ...makeUser(), services } as IUser,
			});
			const untouched = mapped({ event: 'fileUploaded', message: makeMessage(), room: makeRoom(), user: plainUser });

			expect(withUser.user).to.not.have.property('services');
			expect(withOwner.owner).to.not.have.property('services');
			expect(JSON.stringify([withUser, withOwner])).to.not.include('super-secret-hash');
			expect(untouched.user).to.equal(plainUser);
		});

		it('maps nothing when the event lacks the context it needs', () => {
			const message = makeMessage();
			const room = makeRoom();
			const user = makeUser();

			const incomplete: Parameters<typeof sharedTriggerHandler.mapEventArgsToData>[1][] = [
				{ event: 'roomCreated', message, room },
				{ event: 'roomCreated', owner: user },
				{ event: 'roomArchived', message, room },
				{ event: 'roomJoined', message, room },
				{ event: 'roomLeft', message, room },
				{ event: 'roomJoined', user },
				{ event: 'userCreated', message, room },
				{ event: 'sendMessage', room, user, owner: user },
				{ event: 'sendMessage', message },
				{ event: 'fileUploaded', room, user },
				{ event: 'fileUploaded', message, user },
			];

			for (const args of incomplete) {
				expect(mapped(args)).to.deep.equal({ token: 'tok', bot: false });
			}
		});
	});

	describe('sendMessage', () => {
		const outgoing = (channel = '') => ({ channel, message: { msg: 'response' } }) as any;

		it('sends as the impersonated user', async () => {
			const impersonated = makeUser({ username: 'sender' });
			usersModel.findOneByUsernameIgnoringCase.resolves(impersonated);

			await triggerHandler.sendMessage({
				trigger: makeIntegration({ impersonateUser: true }),
				room: makeRoom(),
				message: outgoing(),
				data: { bot: false, user_name: 'sender' },
			});

			expect(usersModel.findOneByUsernameIgnoringCase.args).to.deep.equal([['sender']]);
			sinon.assert.calledWithExactly(processWebhookMessage, sinon.match.defined, sinon.match.same(impersonated), sinon.match.defined);
		});

		it('falls back to the integration user when the impersonated user does not exist', async () => {
			usersModel.findOneByUsernameIgnoringCase.onFirstCall().resolves(null);

			const result = await triggerHandler.sendMessage({
				trigger: makeIntegration({ impersonateUser: true, username: 'rocket.cat' }),
				room: makeRoom(),
				message: outgoing(),
				data: { bot: false, user_name: 'ghost' },
			});

			expect(usersModel.findOneByUsernameIgnoringCase.args).to.deep.equal([['ghost'], ['rocket.cat']]);
			expect(result).to.deep.equal([{ channel: '#room-1', message: { _id: 'sent-1' } }]);
		});

		it('sends nothing when the integration user does not exist', async () => {
			usersModel.findOneByUsernameIgnoringCase.resolves(null);

			const result = await triggerHandler.sendMessage({
				trigger: makeIntegration(),
				room: makeRoom(),
				message: outgoing(),
				data: { bot: false },
			});

			expect(result).to.be.undefined;
			expect(processWebhookMessage.called).to.be.false;
		});

		it('resolves the destination from the supplied name, then the message channel, then the target room', async () => {
			getRoomByNameOrIdWithOptionToJoin.resolves(makeRoom());
			const trigger = makeIntegration({ targetRoom: '#target' });

			await triggerHandler.sendMessage({ trigger, nameOrId: '#explicit', message: outgoing('#from-message'), data: { bot: false } });
			await triggerHandler.sendMessage({ trigger, message: outgoing('#from-message'), data: { bot: false } });
			await triggerHandler.sendMessage({ trigger, message: outgoing(), data: { bot: false } });

			expect(getRoomByNameOrIdWithOptionToJoin.args.map(([arg]) => [arg.nameOrId, arg.errorOnEmpty])).to.deep.equal([
				['#explicit', false],
				['#from-message', false],
				['#target', false],
			]);
		});

		it('falls back to the supplied room when no destination resolves or none is configured', async () => {
			const room = makeRoom({ _id: 'fallback-room' });

			await triggerHandler.sendMessage({ trigger: makeIntegration(), room, message: outgoing('#missing'), data: { bot: false } });
			await triggerHandler.sendMessage({ trigger: makeIntegration(), room, message: outgoing(), data: { bot: false } });

			expect(getRoomByNameOrIdWithOptionToJoin.callCount).to.equal(1);
			expect(processWebhookMessage.args.map(([, , defaults]) => defaults?.channel)).to.deep.equal(['#fallback-room', '#fallback-room']);
		});

		it('sends nothing when no room is available at all', async () => {
			const result = await triggerHandler.sendMessage({ trigger: makeIntegration(), message: outgoing(), data: { bot: false } });

			expect(result).to.be.undefined;
			expect(processWebhookMessage.called).to.be.false;
		});

		it('tags the message with the integration and passes its defaults, addressing direct messages with @', async () => {
			const message = outgoing();

			await triggerHandler.sendMessage({
				trigger: makeIntegration({ _id: 'integration-42', alias: 'Robot', avatar: 'https://avatar.example/a.png', emoji: ':robot:' }),
				room: makeRoom({ _id: 'dm-1', t: 'd' }),
				message,
				data: { bot: false },
			});

			expect(message.bot).to.deep.equal({ i: 'integration-42' });
			sinon.assert.calledWithExactly(processWebhookMessage, message, sinon.match.defined, {
				alias: 'Robot',
				avatar: 'https://avatar.example/a.png',
				emoji: ':robot:',
				channel: '@dm-1',
			});
		});

		it('defaults alias, avatar and emoji to empty strings, addressing channels with #', async () => {
			await triggerHandler.sendMessage({ trigger: makeIntegration(), room: makeRoom(), message: outgoing(), data: { bot: false } });

			sinon.assert.calledWithExactly(processWebhookMessage, sinon.match.defined, sinon.match.defined, {
				alias: '',
				avatar: '',
				emoji: '',
				channel: '#room-1',
			});
		});
	});

	describe('executeTriggerUrl', () => {
		it('does nothing when the integration is not enabled', async () => {
			await runUrl(register({ enabled: false }));

			expect(updateHistory.called).to.be.false;
			expect(serverFetch.called).to.be.false;
		});

		it('runs when a trigger word starts the message, or appears anywhere when that is allowed', async () => {
			const atStart = register({ _id: 'at-start', triggerWords: ['deploy'] });
			const anywhere = register({ _id: 'anywhere', triggerWords: ['deploy'], triggerWordAnywhere: true });

			await runUrl(atStart, { message: makeMessage({ msg: 'deploy it' }) });
			await runUrl(atStart, { message: makeMessage({ msg: 'please deploy it' }) });
			await runUrl(anywhere, { message: makeMessage({ msg: 'please deploy it' }) });
			await runUrl(anywhere, { message: makeMessage({ msg: 'nothing to see' }) });

			expect(serverFetch.callCount).to.equal(2);
			expect(updateHistory.args.filter(([arg]) => arg.step === 'mapped-args-to-data').map(([arg]) => arg.triggerWord)).to.deep.equal([
				'deploy',
				'deploy',
			]);
		});

		it('ignores trigger words for events that do not use them', async () => {
			await runUrl(register({ event: 'roomArchived', triggerWords: ['deploy'] }), {
				event: 'roomArchived',
				message: makeMessage({ msg: 'nothing to see' }),
			});

			expect(serverFetch.callCount).to.equal(1);
		});

		it('skips edited messages unless the integration runs on edits', async () => {
			const edited = makeMessage({ editedAt: new Date('2024-01-03T00:00:00.000Z') });

			await runUrl(register({ _id: 'no-edits', runOnEdits: false }), { message: edited });
			await runUrl(register({ _id: 'edits', runOnEdits: true }), { message: edited });

			expect(serverFetch.callCount).to.equal(1);
			sinon.assert.match(historyCall('start-execute-trigger-url'), { integration: sinon.match({ _id: 'edits' }) });
		});

		it('stops when the preparation script returns no request options', async () => {
			engine.prepareOutgoingRequest.resolves(undefined as any);

			await runUrl(register());

			sinon.assert.match(historyCall('after-prepare-no-opts'), { finished: true });
			expect(serverFetch.called).to.be.false;
		});

		it('sends a message returned by the preparation script before calling the webhook', async () => {
			engine.prepareOutgoingRequest.resolves({
				url: 'https://hooks.example/one',
				method: 'POST',
				headers: {},
				message: { text: 'prepared' },
			});

			await runUrl(register());

			sinon.assert.match(historyCall('after-prepare-send-message'), {
				prepareSentMessage: [{ channel: '#room-1', message: { _id: 'sent-1' } }],
			});
			expect(serverFetch.callCount).to.equal(1);
		});

		it('stops when the message returned by the preparation script cannot be delivered', async () => {
			processWebhookMessage.resolves(undefined as any);
			engine.prepareOutgoingRequest.resolves({
				url: 'https://hooks.example/one',
				method: 'POST',
				headers: {},
				message: { text: 'prepared' },
			});

			await runUrl(register());

			sinon.assert.match(historyCall('after-prepare-send-message-failed'), { finished: true });
			expect(serverFetch.called).to.be.false;
		});

		it('stops when the prepared request has no url or no method', async () => {
			const integration = register();
			engine.prepareOutgoingRequest.onFirstCall().resolves({ method: 'POST', headers: {} });
			engine.prepareOutgoingRequest.onSecondCall().resolves({ url: 'https://hooks.example/one', headers: {} });

			await runUrl(integration);
			await runUrl(integration);

			expect(historySteps().filter((step) => step === 'after-prepare-no-url_or_method')).to.have.lengthOf(2);
			expect(serverFetch.called).to.be.false;
		});

		it('wraps script engine errors in ClientSafeError and rethrows anything else untouched', async () => {
			const integration = register();
			engine.prepareOutgoingRequest.onFirstCall().rejects(new Error('the script blew up'));
			engine.prepareOutgoingRequest.onSecondCall().callsFake(() => Promise.reject('just a string'));

			const error = await runUrl(integration).catch((e) => e);
			expect(error).to.be.instanceOf(ClientSafeError);
			expect(error.error).to.equal('the script blew up');
			await expect(runUrl(integration)).to.be.rejected.and.eventually.equal('just a string');
			expect(serverFetch.called).to.be.false;
		});

		it('rejects a malformed auth option and turns a valid one into a basic authorization header', async () => {
			const integration = register();
			engine.prepareOutgoingRequest.onFirstCall().resolves({
				url: 'https://hooks.example/one',
				method: 'POST',
				headers: {},
				auth: 'nocolon',
			});
			engine.prepareOutgoingRequest.onSecondCall().resolves({
				url: 'https://hooks.example/one',
				method: 'POST',
				headers: {},
				auth: 'user:pass',
			});

			await expect(runUrl(integration)).to.be.rejectedWith('auth option should be of the form "username:password"');
			expect(serverFetch.called).to.be.false;

			await runUrl(integration);
			sinon.assert.match(fetchOptions().headers, { Authorization: `Basic ${Buffer.from('user:pass').toString('base64')}` });
		});

		it('sends data as a json body with the fixed request options', async () => {
			settings.get.callsFake((key: string) => key === 'Allow_Invalid_SelfSigned_Certs');

			await runUrl(register());

			const [url, options, allowInvalidCerts] = serverFetch.args[0] as unknown as [string, Record<string, any>, boolean];
			expect(url).to.equal('https://hooks.example/one');
			sinon.assert.match(options, { method: 'POST', ignoreSsrfValidation: true, size: 10 * 1024 * 1024 });
			expect(options.headers['Content-Type']).to.equal('application/json');
			sinon.assert.match(options.body, { token: 'integration-token', text: 'hello world', channel_id: 'room-1' });
			expect(allowInvalidCerts).to.equal(true);
			sinon.assert.match(historyCall('pre-http-call'), { httpCallData: options.body });
		});

		it('omits the json header and body without data, and forwards a configured timeout', async () => {
			engine.prepareOutgoingRequest.resolves({
				url: 'https://hooks.example/one',
				method: 'POST',
				headers: {},
				timeout: 4000,
			} as any);

			await runUrl(register());

			expect(fetchOptions().headers['Content-Type']).to.be.undefined;
			expect(fetchOptions().body).to.be.undefined;
			expect(fetchOptions().timeout).to.equal(4000);
		});
	});

	describe('response processing', () => {
		it('parses json and javascript bodies only', async () => {
			const integration = register();
			const parseable = [
				'application/json',
				'text/javascript',
				'application/javascript',
				'application/x-javascript',
				'application/json; charset=utf-8',
			];

			for (const contentType of [...parseable, 'text/html', null]) {
				serverFetch.onCall(serverFetch.callCount).resolves(
					// A Buffer body is the only way to get a response with no content-type header at all.
					contentType
						? new Response('{"text":"parsed"}', { headers: { 'Content-Type': contentType } })
						: new Response(Buffer.from('{"text":"parsed"}')),
				);
				await runUrl(integration);
			}

			expect(processWebhookMessage.args.map(([message]) => message.text)).to.deep.equal(parseable.map(() => 'parsed'));
		});

		it('tolerates an unparseable json body', async () => {
			serverFetch.resolves(new Response('not json at all', { headers: { 'Content-Type': 'application/json' } }));

			await runUrl(register());

			sinon.assert.match(historyCall('after-http-call'), { httpResult: 'not json at all' });
			expect(processWebhookMessage.called).to.be.false;
		});

		it('records an empty body as a failed call', async () => {
			serverFetch.resolves(new Response(''));

			await runUrl(register());

			sinon.assert.match(historyCall('after-http-call'), { httpError: null, httpResult: '' });
			sinon.assert.match(historyCall('failed-and-not-configured-to-retry'), { error: true });
		});

		it('sends a message returned by the response script', async () => {
			engine.processOutgoingResponse.resolves({ text: 'from the script' } as any);

			await runUrl(register());

			sinon.assert.match(historyCall('after-process-send-message'), {
				processSentMessage: [{ channel: '#room-1', message: { _id: 'sent-1' } }],
				finished: true,
			});
			expect(historyCall('url-response-sent-message')).to.be.undefined;
		});

		it('stops when a message returned by the response script cannot be delivered', async () => {
			engine.processOutgoingResponse.resolves({ text: 'from the script' } as any);
			processWebhookMessage.resolves(undefined as any);

			await runUrl(register());

			sinon.assert.match(historyCall('after-process-send-message-failed'), { finished: true });
		});

		it('stops when the response script explicitly returns false', async () => {
			engine.processOutgoingResponse.resolves(false);

			await runUrl(register());

			sinon.assert.match(historyCall('after-process-false-result'), { finished: true });
			expect(processWebhookMessage.called).to.be.false;
		});

		it('posts a successful response carrying text or attachments', async () => {
			const integration = register();
			serverFetch
				.onFirstCall()
				.resolves(new Response('{"text":"all good"}', { status: 201, headers: { 'Content-Type': 'application/json' } }));
			serverFetch
				.onSecondCall()
				.resolves(new Response('{"attachments":[{"title":"report"}]}', { status: 202, headers: { 'Content-Type': 'application/json' } }));

			await runUrl(integration);
			await runUrl(integration);

			const messages = processWebhookMessage.args.map(([message]) => message);
			expect(messages).to.have.lengthOf(2);
			sinon.assert.match(messages[0], { text: 'all good' });
			sinon.assert.match(messages[1], { attachments: [{ title: 'report' }] });
			sinon.assert.match(historyCall('url-response-sent-message'), {
				resultMessage: [{ channel: '#room-1', message: { _id: 'sent-1' } }],
				finished: true,
			});
		});

		it('posts nothing for a successful response with neither text nor attachments', async () => {
			serverFetch.resolves(new Response('{"other":"value"}', { headers: { 'Content-Type': 'application/json' } }));

			await runUrl(register());

			expect(processWebhookMessage.called).to.be.false;
			expect(historyCall('url-response-sent-message')).to.be.undefined;
		});

		it('records a failure when the successful response message cannot be delivered', async () => {
			processWebhookMessage.resolves(undefined as any);

			await runUrl(register());

			sinon.assert.match(historyCall('after-http-call-send-message-failed'), { finished: true });
		});

		it('disables the integration on a 410 response', async () => {
			serverFetch.resolves(new Response('gone forever', { status: 410 }));

			await runUrl(register({ _id: 'gone-1' }));

			sinon.assert.calledWithExactly(integrationsModel.updateOne, { _id: 'gone-1' }, { $set: { enabled: false } });
			sinon.assert.calledWithExactly(notifyOnIntegrationChangedById, 'gone-1');
			sinon.assert.match(historyCall('after-process-http-status-410'), { error: true });
		});

		it('records a 500 response without disabling the integration', async () => {
			serverFetch.resolves(new Response('kaboom', { status: 500 }));

			await runUrl(register());

			sinon.assert.match(historyCall('after-process-http-status-500'), { error: true });
			expect(integrationsModel.updateOne.called).to.be.false;
		});

		it('records a failure that is not configured to retry', async () => {
			serverFetch.resolves(new Response('bad request', { status: 400 }));

			await runUrl(register({ retryFailedCalls: false }));

			sinon.assert.match(historyCall('failed-and-not-configured-to-retry'), { error: true });
		});

		it('records a rejected request', async () => {
			const err = new Error('connection refused');
			serverFetch.rejects(err);

			await runUrl(register());

			expect(historyCall('after-http-call')?.httpError).to.equal(err);
			expect(historyCall('after-http-call')?.httpResult).to.be.null;
			expect(processWebhookMessage.called).to.be.false;
		});
	});

	describe('retries', () => {
		beforeEach(() => {
			serverFetch.callsFake(async () => new Response('bad request', { status: 400 }));
		});

		(
			[
				['powers-of-ten', 100, 1000],
				['powers-of-two', 2000, 4000],
				['increments-of-two', 2000, 4000],
			] as const
		).forEach(([retryDelay, firstWait, secondWait]) => {
			it(`retries with ${retryDelay} delays of ${firstWait}ms and then ${secondWait}ms`, async () => {
				await runUrl(register({ retryFailedCalls: true, retryCount: 3, retryDelay }));
				sinon.assert.match(historyCall('going-to-retry-1'), { error: true });

				for (const [wait, expectedCalls] of [
					[firstWait, 2],
					[secondWait, 3],
				]) {
					clock.tick(wait - 1);
					await settle();
					expect(serverFetch.callCount).to.equal(expectedCalls - 1);

					clock.tick(1);
					await settle();
					expect(serverFetch.callCount).to.equal(expectedCalls);
				}
			});
		});

		it('records an invalid retry delay without retrying', async () => {
			await runUrl(register({ retryFailedCalls: true, retryCount: 3, retryDelay: 'every-other-tuesday' as any }));

			sinon.assert.match(historyCall('failed-and-retry-delay-is-invalid'), { error: true, errorStack: sinon.match.string });
			clock.tick(60_000);
			await settle();
			expect(serverFetch.callCount).to.equal(1);
		});

		it('does not retry once retries are exhausted or when they are not fully configured', async () => {
			await runUrl(register({ _id: 'exhausted', retryFailedCalls: true, retryCount: 2, retryDelay: 'powers-of-two' }), {}, 2);
			await runUrl(register({ _id: 'no-delay', retryFailedCalls: true, retryCount: 3, retryDelay: undefined }));
			await runUrl(register({ _id: 'no-count', retryFailedCalls: true, retryCount: 0, retryDelay: 'powers-of-two' }));

			expect(historySteps().filter((step) => step === 'too-many-retries' || step === 'failed-and-not-configured-to-retry')).to.deep.equal([
				'too-many-retries',
				'too-many-retries',
				'failed-and-not-configured-to-retry',
			]);
			clock.tick(60_000);
			await settle();
			expect(serverFetch.callCount).to.equal(3);
		});
	});

	describe('replay', () => {
		it('refuses to replay a non-outgoing integration or a history record without data', async () => {
			await expect(triggerHandler.replay(makeIntegration({ type: 'webhook-incoming' as any }), makeHistory())).to.be.rejectedWith(
				'integration-type-must-be-outgoing',
			);
			await expect(triggerHandler.replay(makeIntegration(), makeHistory({ data: undefined }))).to.be.rejectedWith(
				'history-data-must-be-defined',
			);
			expect(serverFetch.called).to.be.false;
		});

		it('does nothing when the history record has no url', async () => {
			const integration = register();

			await expect(triggerHandler.replay(integration, makeHistory({ url: undefined }))).to.eventually.be.undefined;
			await settle();

			expect(serverFetch.called).to.be.false;
			expect(updateHistory.called).to.be.false;
		});

		it('resolves the referenced records and replays against the stored url and event', async () => {
			const integration = register();
			usersModel.findOneById.callsFake(async (id: string) => makeUser({ _id: id }));
			messagesModel.findOneById.resolves(makeMessage({ msg: 'replayed message' }));
			roomsModel.findOneById.resolves(makeRoom());

			await triggerHandler.replay(integration, makeHistory());
			await settle();

			expect(usersModel.findOneById.args).to.deep.equal([['owner-9'], ['user-1']]);
			sinon.assert.calledWithExactly(messagesModel.findOneById, 'message-1');
			sinon.assert.calledWithExactly(roomsModel.findOneById, 'room-1');
			sinon.assert.match(historyCall('start-execute-trigger-url'), { event: 'sendMessage', integration });
			expect(fetchedUrls()).to.deep.equal(['https://hooks.example/replayed']);
			sinon.assert.match(fetchOptions().body, { channel_id: 'room-1', channel_name: 'general', text: 'replayed message' });
		});
	});

	describe('payloads for message-less events', () => {
		it('sends the full event payload for every event dispatched without a message', async () => {
			const owner = makeUser({ _id: 'owner-9', username: 'creator' });
			const user = makeUser({ _id: 'user-7', username: 'member' });
			const privateRoom = makeRoom({ _id: 'room-p', name: 'private-room', t: 'p' });
			const publicRoom = makeRoom({ _id: 'room-c', name: 'public-room', t: 'c' });

			const events: [string, ...unknown[]][] = [
				['roomCreated', owner, privateRoom],
				['roomArchived', privateRoom, user],
				// roomJoined/roomLeft do use channels, so they land in the public-channel bucket.
				['roomJoined', user, publicRoom],
				['roomLeft', { user }, publicRoom],
				['userCreated', user],
			];

			for (const [event] of events) {
				triggerHandler.addIntegration(makeIntegration({ _id: event, event: event as IOutgoingIntegration['event'] }));
			}
			for (const args of events) {
				await triggerHandler.executeTriggers(...args);
			}
			await settle();

			const bodies = serverFetch.args.map(([, options]) => (options as Record<string, any>).body);
			expect(bodies).to.have.lengthOf(5);
			sinon.assert.match(bodies[0], {
				token: 'integration-token',
				bot: false,
				channel_id: 'room-p',
				channel_name: 'private-room',
				timestamp: privateRoom.ts,
				user_id: 'owner-9',
				user_name: 'creator',
				owner,
				room: privateRoom,
			});
			sinon.assert.match(bodies[1], {
				token: 'integration-token',
				bot: false,
				channel_id: 'room-p',
				channel_name: 'private-room',
				user_id: 'user-7',
				user_name: 'member',
				user,
				room: privateRoom,
			});
			expect(bodies[1].timestamp).to.be.instanceOf(Date);
			sinon.assert.match(bodies[2], {
				token: 'integration-token',
				bot: false,
				channel_id: 'room-c',
				channel_name: 'public-room',
				user_id: 'user-7',
				user_name: 'member',
				user,
				room: publicRoom,
			});
			expect(bodies[2].timestamp).to.be.instanceOf(Date);
			sinon.assert.match(bodies[3], {
				token: 'integration-token',
				bot: false,
				channel_id: 'room-c',
				channel_name: 'public-room',
				user_id: 'user-7',
				user_name: 'member',
				user,
				room: publicRoom,
			});
			expect(bodies[3].timestamp).to.be.instanceOf(Date);
			sinon.assert.match(bodies[4], {
				token: 'integration-token',
				bot: false,
				timestamp: user.createdAt,
				user_id: 'user-7',
				user_name: 'member',
				user,
			});
			expect(bodies[4]).to.not.have.property('channel_id');
		});
	});
});

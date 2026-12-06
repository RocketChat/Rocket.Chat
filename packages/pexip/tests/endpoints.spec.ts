const findOneByProviderNameAndSipAlias = jest.fn();
const findOneById = jest.fn();
const setStatus = jest.fn();
const recordProviderParticipant = jest.fn();
const setProviderParticipantWaiting = jest.fn();
const recordExternalParticipant = jest.fn();
const setExternalParticipantWaiting = jest.fn();

jest.mock('@rocket.chat/models', () => ({
	VideoConference: {
		findOneByProviderNameAndSipAlias: (...args: unknown[]) => findOneByProviderNameAndSipAlias(...args),
		findOneById: (...args: unknown[]) => findOneById(...args),
	},
}));

jest.mock('@rocket.chat/core-services', () => ({
	VideoConf: {
		setStatus: (...args: unknown[]) => setStatus(...args),
		recordProviderParticipant: (...args: unknown[]) => recordProviderParticipant(...args),
		setProviderParticipantWaiting: (...args: unknown[]) => setProviderParticipantWaiting(...args),
		recordExternalParticipant: (...args: unknown[]) => recordExternalParticipant(...args),
		setExternalParticipantWaiting: (...args: unknown[]) => setExternalParticipantWaiting(...args),
	},
}));

// oxlint-disable-next-line import-x/first -- the mocks above must be registered before the modules under test
import { EventSinkEndpoint } from '../src/endpoints/eventSink';
// oxlint-disable-next-line import-x/first
import { ServerConfigurationEndpoint } from '../src/endpoints/serviceConfiguration';

const pexip = {
	settings: {
		pins: { host: '', guest: '' },
		customization: { locked: true, themeName: 'rocket.chat', meetingLayout: 'one_main_seven_pips', overlayText: true },
	},
	createAndStorePinsForCall: jest.fn().mockResolvedValue(['1234', '5678']),
} as never;

// A member's own connection: tagged with their user id, to a conference named by its id.
const memberEvent = (event: string, overrides: Record<string, unknown> = {}) => ({
	event,
	data: {
		destination_alias: 'sip:call1@pexip.example',
		source_alias: 'sip:caller@example',
		protocol: 'WebRTC',
		call_direction: 'in',
		call_tag: 'user1',
		uuid: 'p1',
		connect_time: 1795702085,
		...overrides,
	},
});

/** The endpoint hands the recording off without waiting, so a test has to let the microtask queue drain. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
	jest.clearAllMocks();
	findOneByProviderNameAndSipAlias.mockResolvedValue(null);
	findOneById.mockResolvedValue(null);
	setStatus.mockResolvedValue(undefined);
	recordProviderParticipant.mockResolvedValue(undefined);
	setProviderParticipantWaiting.mockResolvedValue(undefined);
	recordExternalParticipant.mockResolvedValue(undefined);
	setExternalParticipantWaiting.mockResolvedValue(undefined);
});

describe('ServerConfigurationEndpoint', () => {
	const endpoint = () => new ServerConfigurationEndpoint(pexip);

	it('should resolve an all-digit alias as a SIP alias', async () => {
		findOneByProviderNameAndSipAlias.mockResolvedValue({ _id: 'call1', title: 'Standup' });

		await endpoint().get({ local_alias: 'sip:12345678@pexip.example' } as never);

		expect(findOneByProviderNameAndSipAlias).toHaveBeenCalledWith('core.pexip', '12345678');
		expect(findOneById).not.toHaveBeenCalled();
	});

	// A conference id is not all digits, so there is no alias to try first.
	it('should resolve anything else as a conference id', async () => {
		findOneById.mockResolvedValue({ _id: 'aBc123', title: 'Standup' });

		await endpoint().get({ local_alias: 'sip:aBc123@pexip.example' } as never);

		expect(findOneByProviderNameAndSipAlias).not.toHaveBeenCalled();
		expect(findOneById).toHaveBeenCalledWith('aBc123');
	});

	// An alias is released when its call ends, so a number that matches nothing may still be an id.
	it('should fall through to the id when no conference holds the alias', async () => {
		findOneById.mockResolvedValue({ _id: '12345678', title: 'Standup' });

		const config = await endpoint().get({ local_alias: '12345678' } as never);

		expect(findOneById).toHaveBeenCalledWith('12345678');
		expect(config).not.toBeNull();
	});

	it('should take a bare alias as readily as a SIP URI', async () => {
		findOneByProviderNameAndSipAlias.mockResolvedValue({ _id: 'call1' });

		await endpoint().get({ local_alias: '12345678' } as never);

		expect(findOneByProviderNameAndSipAlias).toHaveBeenCalledWith('core.pexip', '12345678');
	});

	it('should answer with nothing when the request carries no alias', async () => {
		expect(await endpoint().get({} as never)).toBeNull();
	});

	it('should answer with nothing when the alias names no conference', async () => {
		expect(await endpoint().get({ local_alias: '12345678' } as never)).toBeNull();
	});
});

describe('EventSinkEndpoint', () => {
	const endpoint = () => new EventSinkEndpoint(pexip);

	beforeEach(() => findOneById.mockResolvedValue({ _id: 'call1' }));

	it('should record a member connecting', async () => {
		await endpoint().post(memberEvent('participant_connected') as never);
		await settle();

		expect(recordProviderParticipant).toHaveBeenCalledWith('call1', 'user1', {
			id: 'p1',
			connectedAt: new Date(1795702085 * 1000),
		});
	});

	it('should record a member disconnecting', async () => {
		await endpoint().post(memberEvent('participant_disconnected', { end_time: 1795702205 }) as never);
		await settle();

		expect(recordProviderParticipant).toHaveBeenCalledWith(
			'call1',
			'user1',
			expect.objectContaining({ id: 'p1', leftAt: new Date(1795702205 * 1000) }),
		);
	});

	// An outbound leg is the conference dialling somebody, not somebody arriving in it.
	it('should ignore a leg the conference placed itself', async () => {
		await endpoint().post(memberEvent('participant_connected', { call_direction: 'out' }) as never);
		await settle();

		expect(recordProviderParticipant).not.toHaveBeenCalled();
	});

	it('should ignore an arrival that names no conference', async () => {
		await endpoint().post(memberEvent('participant_connected', { destination_alias: '' }) as never);
		await settle();

		expect(recordProviderParticipant).not.toHaveBeenCalled();
	});

	// Pexip is waiting on the acknowledgement; recording somebody must not hold it up or fail it.
	it('should not fail the request when recording throws', async () => {
		recordProviderParticipant.mockRejectedValue(new Error('no such conference'));

		await expect(endpoint().post(memberEvent('participant_connected') as never)).resolves.toBeUndefined();
		await settle();
	});

	describe('lobby', () => {
		it('should record a connection that arrives in the lobby as waiting', async () => {
			await endpoint().post(memberEvent('participant_connected', { service_type: 'waiting_room' }) as never);
			await settle();

			expect(recordProviderParticipant).toHaveBeenCalledWith('call1', 'user1', expect.objectContaining({ id: 'p1', waiting: true }));
		});

		it('should record a connection that arrives straight in the call as not waiting', async () => {
			await endpoint().post(memberEvent('participant_connected', { service_type: 'conference' }) as never);
			await settle();

			expect(recordProviderParticipant).toHaveBeenCalledWith('call1', 'user1', expect.not.objectContaining({ waiting: true }));
		});

		it('should stop a connection waiting once Pexip moves it into the conference', async () => {
			await endpoint().post(memberEvent('participant_updated', { service_type: 'conference' }) as never);
			await settle();

			expect(setProviderParticipantWaiting).toHaveBeenCalledWith('call1', 'user1', 'p1', false);
		});

		it('should keep a connection waiting while Pexip still has it in the lobby', async () => {
			await endpoint().post(memberEvent('participant_updated', { service_type: 'waiting_room' }) as never);
			await settle();

			expect(setProviderParticipantWaiting).toHaveBeenCalledWith('call1', 'user1', 'p1', true);
		});

		// A participant who did not enter a PIN is stopped at the prompt, and a host can let them in from there.
		it('should record a connection that arrives at the PIN prompt as waiting', async () => {
			await endpoint().post(memberEvent('participant_connected', { service_type: 'ivr' }) as never);
			await settle();

			expect(recordProviderParticipant).toHaveBeenCalledWith('call1', 'user1', expect.objectContaining({ id: 'p1', waiting: true }));
		});

		// Without a call tag there is no member to hold the connection, so the call holds it.
		describe('for somebody who did not join through Rocket.Chat', () => {
			const deviceEvent = (event: string, overrides: Record<string, unknown> = {}) => memberEvent(event, { call_tag: '', ...overrides });

			it('should record their connection on the call', async () => {
				await endpoint().post(deviceEvent('participant_connected', { service_type: 'ivr' }) as never);
				await settle();

				expect(recordExternalParticipant).toHaveBeenCalledWith('call1', expect.objectContaining({ id: 'p1', waiting: true }));
				expect(recordProviderParticipant).not.toHaveBeenCalled();
			});

			it('should record their connection ending', async () => {
				await endpoint().post(deviceEvent('participant_disconnected', { service_type: 'ivr', end_time: 1795702205 }) as never);
				await settle();

				expect(recordExternalParticipant).toHaveBeenCalledWith(
					'call1',
					expect.objectContaining({ id: 'p1', leftAt: new Date(1795702205 * 1000) }),
				);
			});

			it('should follow their connection out of the PIN prompt', async () => {
				await endpoint().post(deviceEvent('participant_updated', { service_type: 'conference' }) as never);
				await settle();

				expect(setExternalParticipantWaiting).toHaveBeenCalledWith('call1', 'p1', false);
				expect(setProviderParticipantWaiting).not.toHaveBeenCalled();
			});
		});

		it('should not record a new connection on an update', async () => {
			await endpoint().post(memberEvent('participant_updated', { service_type: 'conference' }) as never);
			await settle();

			expect(recordProviderParticipant).not.toHaveBeenCalled();
		});
	});

	it('should flag a conference as ended', async () => {
		await endpoint().post({ event: 'conference_ended', data: { name: 'call1' } } as never);

		expect(setStatus).toHaveBeenCalledWith('call1', 3);
	});

	it('should swallow an end it cannot apply', async () => {
		setStatus.mockRejectedValue(new Error('invalid-call'));

		await expect(endpoint().post({ event: 'conference_ended', data: { name: '12345678' } } as never)).resolves.toBeUndefined();
	});
});

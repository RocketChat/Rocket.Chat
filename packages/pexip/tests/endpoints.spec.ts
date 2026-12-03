const findOneByProviderNameAndSipAlias = jest.fn();
const findOneById = jest.fn();

jest.mock('@rocket.chat/models', () => ({
	VideoConference: {
		findOneByProviderNameAndSipAlias: (...args: unknown[]) => findOneByProviderNameAndSipAlias(...args),
		findOneById: (...args: unknown[]) => findOneById(...args),
	},
}));

jest.mock('@rocket.chat/core-services', () => ({
	VideoConf: {},
}));

// oxlint-disable-next-line import-x/first -- the mocks above must be registered before the modules under test
import { ServerConfigurationEndpoint } from '../src/endpoints/serviceConfiguration';

const pexip = {
	settings: {
		pins: { host: '', guest: '' },
		customization: { locked: true, themeName: 'rocket.chat', meetingLayout: 'one_main_seven_pips', overlayText: true },
	},
	createAndStorePinsForCall: jest.fn().mockResolvedValue(['1234', '5678']),
} as never;

beforeEach(() => {
	jest.clearAllMocks();
	findOneByProviderNameAndSipAlias.mockResolvedValue(null);
	findOneById.mockResolvedValue(null);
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

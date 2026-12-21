const callLoginMethod = jest.fn();
const openCASLoginPopup = jest.fn();
let loginWithCas: (_?: unknown, callback?: (err?: any) => void) => void;

jest.mock('meteor/meteor', () => ({
	Meteor: {
		set loginWithCas(fn: typeof loginWithCas) {
			loginWithCas = fn;
		},
	},
}));

jest.mock('../../lib/2fa/overrideLoginMethod', () => ({
	callLoginMethod: (...args: unknown[]) => callLoginMethod(...args),
}));

jest.mock('../../lib/openCASLoginPopup', () => ({
	openCASLoginPopup: (...args: unknown[]) => openCASLoginPopup(...args),
}));

beforeAll(async () => {
	await import('./cas');
});

beforeEach(() => {
	jest.clearAllMocks();
	callLoginMethod.mockResolvedValue(undefined);
});

const login = () => new Promise<unknown>((resolve) => loginWithCas(undefined, resolve));

describe('loginWithCas', () => {
	it('should log in with the token the server handed to the popup, not the one the client picked for the callback', async () => {
		openCASLoginPopup.mockResolvedValue('server-token');

		const error = await login();

		expect(error).toBeUndefined();
		expect(openCASLoginPopup).toHaveBeenCalledTimes(1);
		expect(openCASLoginPopup.mock.calls[0][0]).not.toBe('server-token');
		expect(callLoginMethod).toHaveBeenCalledWith({ methodArguments: [{ cas: { credentialToken: 'server-token' } }] });
	});

	it('should not log in when the popup closes without a token', async () => {
		openCASLoginPopup.mockResolvedValue(undefined);

		const error = await login();

		expect(error).toBeInstanceOf(Error);
		expect(callLoginMethod).not.toHaveBeenCalled();
	});

	it('should report a failure to open the popup', async () => {
		openCASLoginPopup.mockRejectedValue(new Error('Could not open popup'));

		const error = await login();

		expect(error).toEqual(new Error('Could not open popup'));
		expect(callLoginMethod).not.toHaveBeenCalled();
	});
});

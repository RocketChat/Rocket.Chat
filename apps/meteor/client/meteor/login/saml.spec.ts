import { STORAGE_KEYS, getStoredItem, setStoredItem } from '../../lib/sdk/storage';
import { loginWithSamlToken, logoutFromSamlIdp } from './saml';

const mockCallLoginMethod = jest.fn();
const mockRestPost = jest.fn();
const mockSettings: Record<string, unknown> = {
	SAML_Custom_Default: true,
	SAML_Custom_Default_logout_behaviour: 'SAML',
	SAML_Custom_Default_provider: 'idp',
	SAML_Custom_Default_idp_slo_redirect_url: 'https://idp.example.com/slo',
};

jest.mock('../accounts', () => ({
	callLoginMethod: (...args: unknown[]) => mockCallLoginMethod(...args),
	registerLoginWithMethod: jest.fn(),
}));

jest.mock('../../lib/settings', () => ({
	settings: { peek: (id: string) => mockSettings[id] },
}));

jest.mock('../../lib/SDKClient', () => ({
	sdk: { rest: { post: (...args: unknown[]) => mockRestPost(...args) } },
}));

jest.mock('@rocket.chat/ui-client', () => ({
	imperativeModal: {
		open: ({ props }: { props: { onConfirm: (code: string, method: string) => Promise<void> } }) => props.onConfirm('123456', 'totp'),
		close: jest.fn(),
	},
}));

describe('loginWithSamlToken', () => {
	it('sends the SAML credential token again with the code when the server asks for a TOTP code', async () => {
		mockCallLoginMethod.mockRejectedValueOnce({ error: 'totp-required', details: { method: 'totp' } }).mockResolvedValueOnce(undefined);

		await new Promise((resolve) => loginWithSamlToken('credential-token', resolve));

		expect(mockCallLoginMethod).toHaveBeenLastCalledWith({
			methodArguments: [{ totp: { login: { saml: true, credentialToken: 'credential-token' }, code: '123456' } }],
		});
	});
});

describe('logoutFromSamlIdp', () => {
	beforeEach(() => {
		setStoredItem(STORAGE_KEYS.USER_ID, 'user-id');
	});

	it('asks for a local logout when the identity provider gives no logout request', async () => {
		mockRestPost.mockResolvedValue({ success: true });

		await expect(logoutFromSamlIdp()).resolves.toBe(false);

		expect(mockRestPost).toHaveBeenCalledWith('/v1/saml.logout', { provider: 'idp' });
		expect(getStoredItem(STORAGE_KEYS.USER_ID)).toBe('user-id');
	});

	it('asks for a local logout when the single logout call fails', async () => {
		mockRestPost.mockRejectedValue(new Error('network'));

		await expect(logoutFromSamlIdp()).resolves.toBe(false);

		expect(getStoredItem(STORAGE_KEYS.USER_ID)).toBe('user-id');
	});
});

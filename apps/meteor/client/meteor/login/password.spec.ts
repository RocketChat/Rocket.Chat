import { SHA256 } from '@rocket.chat/sha256';

import './password';
import { process2faReturn } from '../../lib/2fa/process2faReturn';
import { callLoginMethod, registerLoginWithMethod } from '../accounts';

jest.mock('../accounts', () => ({ callLoginMethod: jest.fn(), registerLoginWithMethod: jest.fn() }));
jest.mock('../../lib/2fa/process2faReturn', () => ({ process2faReturn: jest.fn() }));

const login = jest.mocked(registerLoginWithMethod).mock.calls[0][1];
const password = ' password with spaces ';
const digest = { digest: SHA256(password), algorithm: 'sha-256' };

beforeEach(() => {
	jest.mocked(callLoginMethod).mockReset().mockResolvedValue(undefined);
});

it.each([
	[' alice@example.org', 'alice@example.org'],
	['alice@example.org ', 'alice@example.org'],
	['\tAlice+tag@example.org\u00a0', 'Alice+tag@example.org'],
	['alice smith@example.org', 'alice smith@example.org'],
])('trims only surrounding email whitespace for %p and preserves the password', (input, email) => {
	login(input, password);
	expect(callLoginMethod).toHaveBeenCalledWith({ methodArguments: [{ user: { email }, password: digest }] });
});

it('preserves usernames and explicitly supplied selectors', () => {
	login(' user ', password);
	expect(callLoginMethod).toHaveBeenLastCalledWith({ methodArguments: [{ user: { username: ' user ' }, password: digest }] });

	const selector = { id: 'user-id' };
	login(selector, password);
	expect(callLoginMethod).toHaveBeenLastCalledWith({ methodArguments: [{ user: selector, password: digest }] });
});

it('uses the same trimmed email for the two-factor prompt and retry', async () => {
	jest.mocked(callLoginMethod).mockRejectedValueOnce({ error: 'totp-required' });
	jest.mocked(process2faReturn).mockImplementationOnce(async ({ onCode }) => onCode('123456', 'email'));

	await new Promise<void>((resolve, reject) => {
		login(' alice@example.org ', password, (error: unknown) => (error ? reject(error) : resolve()));
	});

	expect(process2faReturn).toHaveBeenCalledWith(expect.objectContaining({ emailOrUsername: 'alice@example.org' }));
	expect(callLoginMethod).toHaveBeenLastCalledWith({
		methodArguments: [{ totp: { login: { user: { email: 'alice@example.org' }, password: digest }, code: '123456' } }],
	});
});

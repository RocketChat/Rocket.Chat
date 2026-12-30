import { SHA256 } from '@rocket.chat/sha256';

import { process2faReturn } from '../../lib/2fa/process2faReturn';
import { getLoginWithMethod } from '../accounts';
import { loginWithPasswordAndTOTP } from './password';

const mockCallLoginMethod = jest.fn();

jest.mock('../../lib/2fa/process2faReturn', () => ({ process2faReturn: jest.fn() }));

jest.mock('../accounts', () => {
	const methods = new Map<string, (...args: any[]) => void>();
	return {
		callLoginMethod: (...args: unknown[]) => mockCallLoginMethod(...args),
		registerLoginWithMethod: (name: string, method: (...args: any[]) => void) => methods.set(name, method),
		getLoginWithMethod: (name: string) => methods.get(name),
	};
});

const sha256OfSecret = { digest: '2bb80d537b1da3e38bd30361aa855686bde0eacd7162fef6a25fe97bf527a25b', algorithm: 'sha-256' };

describe('loginWithPassword', () => {
	const password = ' password with spaces ';
	const digest = { digest: SHA256(password), algorithm: 'sha-256' };

	beforeEach(() => {
		mockCallLoginMethod.mockReset().mockResolvedValue(undefined);
	});

	it.each([
		['a username', 'alice', { username: 'alice' }],
		['a username with spaces', ' user ', { username: ' user ' }],
		['an email', 'alice@example.com', { email: 'alice@example.com' }],
		['a user object', { id: 'user-id' }, { id: 'user-id' }],
	])('sends %s as the user selector and the SHA-256 digest of the password', async (_, userDescriptor, user) => {
		const error = await new Promise((resolve) => getLoginWithMethod('loginWithPassword')?.(userDescriptor, 'secret', resolve));

		expect(mockCallLoginMethod).toHaveBeenCalledWith({ user, password: sha256OfSecret });
		expect(error).toBeUndefined();
	});

	it.each([
		[' alice@example.org', 'alice@example.org'],
		['alice@example.org ', 'alice@example.org'],
		['\tAlice+tag@example.org\u00a0', 'Alice+tag@example.org'],
		['alice smith@example.org', 'alice smith@example.org'],
	])('trims only surrounding email whitespace for %p and preserves the password', (input, email) => {
		getLoginWithMethod('loginWithPassword')?.(input, password);
		expect(mockCallLoginMethod).toHaveBeenCalledWith({ user: { email }, password: digest });
	});

	it('uses the same trimmed email for the two-factor prompt and retry', async () => {
		mockCallLoginMethod.mockRejectedValueOnce({ error: 'totp-required' });
		jest.mocked(process2faReturn).mockImplementationOnce(async ({ onCode }) => onCode('123456', 'email'));

		await new Promise<void>((resolve, reject) => {
			getLoginWithMethod('loginWithPassword')?.(' alice@example.org ', password, (error: unknown) => (error ? reject(error) : resolve()));
		});

		expect(process2faReturn).toHaveBeenCalledWith(expect.objectContaining({ emailOrUsername: 'alice@example.org' }));
		expect(mockCallLoginMethod).toHaveBeenLastCalledWith({
			totp: { login: { user: { email: 'alice@example.org' }, password: digest }, code: '123456' },
		});
	});
});

describe('loginWithPasswordAndTOTP', () => {
	const error = { error: 'totp-invalid' };

	beforeEach(() => {
		mockCallLoginMethod.mockRejectedValue(error);
	});

	it('tells the callback when the TOTP login succeeds', async () => {
		mockCallLoginMethod.mockResolvedValue(undefined);
		const callback = jest.fn();

		await loginWithPasswordAndTOTP('alice', 'secret', '123456', callback);

		expect(callback).toHaveBeenCalledWith(undefined);
	});

	it('passes a TOTP failure to the callback without rejecting', async () => {
		const callback = jest.fn();

		await expect(loginWithPasswordAndTOTP('alice', 'secret', '123456', callback)).resolves.toBeUndefined();

		expect(callback).toHaveBeenCalledWith(error);
		expect(mockCallLoginMethod).toHaveBeenCalledWith({
			totp: { login: { user: { username: 'alice' }, password: sha256OfSecret }, code: '123456' },
		});
	});

	it('rejects with the TOTP failure when there is no callback', async () => {
		await expect(loginWithPasswordAndTOTP('alice', 'secret', '123456')).rejects.toBe(error);
	});
});

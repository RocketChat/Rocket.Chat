import { revokeLoginToken } from './revokeLoginToken';

const answer = (status: number) => ({ ok: status < 400, status }) as Response;
const mockFetch = jest.fn();

beforeEach(() => {
	jest.useFakeTimers();
	mockFetch.mockReset();
	global.fetch = mockFetch;
	global.Response ??= class {} as unknown as typeof Response;
});

afterEach(() => jest.useRealTimers());

it('sends the credentials it was given, not the stored ones', async () => {
	mockFetch.mockResolvedValue(answer(200));
	await revokeLoginToken('user-id', 'old');
	expect(mockFetch).toHaveBeenCalledWith(
		expect.stringMatching(/\/api\/v1\/logout$/),
		expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ 'X-User-Id': 'user-id', 'X-Auth-Token': 'old' }) }),
	);
});

it('tries again as soon as the network is back', async () => {
	mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(answer(200));
	const revoked = revokeLoginToken('user-id', 'old');
	await jest.advanceTimersByTimeAsync(0);
	expect(mockFetch).toHaveBeenCalledTimes(1);
	window.dispatchEvent(new Event('online'));
	await revoked;
	expect(mockFetch).toHaveBeenCalledTimes(2);
});

it('stops when the server no longer knows the token', async () => {
	mockFetch.mockResolvedValue(Object.assign(Object.create(Response.prototype), { status: 401 }));
	await revokeLoginToken('user-id', 'old');
	expect(mockFetch).toHaveBeenCalledTimes(1);
});

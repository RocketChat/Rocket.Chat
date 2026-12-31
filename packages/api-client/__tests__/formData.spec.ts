import fetchMock from 'jest-fetch-mock';

import { RestClient } from '../src/index';

fetchMock.enableMocks();

afterAll(() => {
	fetchMock.disableMocks();
});

beforeEach(() => {
	fetchMock.resetMocks();
	fetchMock.mockResponseOnce(JSON.stringify({ success: true }));
});

test('sends regular fields, a File, and nested object fields in FormData', async () => {
	const client = new RestClient({
		baseUrl: 'https://example.com',
	});

	const file = new File(['hello'], 'test.txt', { type: 'text/plain' });

	await client.post('/v1/users.setAvatar' as never, {
		name: 'test.txt',
		file,
		meta: {
			label: 'avatar',
		},
	} as never);

	expect(fetchMock).toHaveBeenCalledTimes(1);

	const body = fetchMock.mock.calls[0]?.[1]?.body;
	expect(body).toBeInstanceOf(FormData);

	const formData = body as FormData;
	expect(formData.get('name')).toBe('test.txt');
	expect(formData.get('file')).toBe(file);
	expect(formData.get('meta[label]')).toBe('avatar');
});

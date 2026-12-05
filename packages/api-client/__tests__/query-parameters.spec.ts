import fetchMock from 'jest-fetch-mock';

import { RestClient } from '../src/index';

fetchMock.enableMocks();
afterAll(() => fetchMock.disableMocks());

test('serializes GET parameters in the request URL', async () => {
	fetchMock.resetMocks();
	fetchMock.mockResponseOnce(JSON.stringify({ users: [], count: 0, offset: 2, total: 0 }));
	const client = new RestClient({ baseUrl: 'https://example.com' });

	await client.get('/v1/users.list', { count: 5, offset: 2 });

	expect(fetchMock).toHaveBeenCalledWith(
		'https://example.com/api/v1/users.list?count=5&offset=2',
		expect.objectContaining({ method: 'GET' }),
	);
});

test('serializes channel member status arrays, sorts keys, and escapes values', async () => {
	fetchMock.resetMocks();
	fetchMock.mockResponseOnce(JSON.stringify({ members: [], count: 0, offset: 0, total: 0 }));
	const client = new RestClient({ baseUrl: 'https://example.com' });

	await client.get('/v1/channels.members', {
		status: ['online', 'away'],
		roomName: 'team/name',
		filter: "a b&c=d+é!'()",
	});

	expect(fetchMock).toHaveBeenCalledWith(
		'https://example.com/api/v1/channels.members?filter=a%20b%26c%3Dd%2B%C3%A9%21%27%28%29&roomName=team%2Fname&status[]=online&status[]=away',
		expect.objectContaining({ method: 'GET' }),
	);
});

test('omits undefined parameters and empty arrays but preserves empty strings', async () => {
	fetchMock.resetMocks();
	fetchMock.mockResponseOnce(JSON.stringify({ members: [], count: 0, offset: 0, total: 0 }));
	const client = new RestClient({ baseUrl: 'https://example.com' });

	await client.get('/v1/channels.members', { roomId: 'room', status: [], filter: '', count: undefined });

	expect(fetchMock).toHaveBeenCalledWith(
		'https://example.com/api/v1/channels.members?filter=&roomId=room',
		expect.objectContaining({ method: 'GET' }),
	);
});

test('does not append a question mark when all GET parameters are omitted', async () => {
	fetchMock.resetMocks();
	fetchMock.mockResponseOnce(JSON.stringify({ users: [], count: 0, offset: 0, total: 0 }));
	const client = new RestClient({ baseUrl: 'https://example.com' });

	await client.get('/v1/users.list', {});

	expect(fetchMock).toHaveBeenCalledWith('https://example.com/api/v1/users.list', expect.objectContaining({ method: 'GET' }));
});

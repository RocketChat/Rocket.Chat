import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));

const runConsumer = (source, moduleType, flags = []) => {
	const result = spawnSync(
		process.execPath,
		['--no-experimental-require-module', `--input-type=${moduleType}`, ...flags, '--eval', source],
		{
			cwd,
			encoding: 'utf8',
			timeout: 5_000,
		},
	);
	assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`);
};

const requestChecks = `
async function check() {
	const requests = [];
	globalThis.fetch = async (url, options) => {
		requests.push({ url, options });
		return new Response(JSON.stringify({ members: [] }));
	};
	const client = new RestClient({
		baseUrl: 'https://example.com',
		credentials: { 'X-User-Id': 'user', 'X-Auth-Token': 'token' },
	});
	assert.deepEqual(await client.get('/v1/channels.members', {
		status: ['online', 'away'],
		roomName: 'team/name',
		filter: "a b&c=d+é!'()",
		empty: '',
		omitted: undefined,
	}), { members: [] });
	assert.equal(requests[0].url, 'https://example.com/api/v1/channels.members?empty=&filter=a%20b%26c%3Dd%2B%C3%A9%21%27%28%29&roomName=team%2Fname&status[]=online&status[]=away');
	assert.equal(requests[0].options.method, 'GET');
	assert.equal(requests[0].options.headers['X-User-Id'], 'user');
	assert.equal(requests[0].options.headers['X-Auth-Token'], 'token');
	await client.get('/v1/users.list', {});
	assert.equal(requests[1].url, 'https://example.com/api/v1/users.list');
}
check().catch((error) => { console.error(error); process.exitCode = 1; });
`;

for (const [moduleType, imports] of [
	['commonjs', "const assert = require('node:assert/strict'); const { RestClient } = require('@rocket.chat/api-client');"],
	['module', "import assert from 'node:assert/strict'; import { RestClient } from '@rocket.chat/api-client';"],
]) {
	test(`${moduleType} consumers serialize requests without require(esm)`, () => {
		runConsumer(`${imports}\n${requestChecks}`, moduleType);
	});
}

test('request failures retain source-mapped API client stack frames', () => {
	runConsumer(
		`const assert = require('node:assert/strict');
		const { RestClient } = require('@rocket.chat/api-client');
		globalThis.fetch = async () => { throw new Error('mapped fetch failure'); };
		const client = new RestClient({ baseUrl: 'https://example.com' });
		assert.rejects(client.get('/v1/users.list', {}), (error) => {
			assert.match(error.stack, /src[\\\\/]index\\.ts:\\d+:\\d+/);
			return true;
		}).catch((error) => { console.error(error); process.exitCode = 1; });`,
		'commonjs',
		['--enable-source-maps'],
	);
});

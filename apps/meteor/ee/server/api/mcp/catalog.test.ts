import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

describe('MCP tool catalog', () => {
	let getCuratedTools: (typeof import('./catalog'))['getCuratedTools'];
	let getExtendedTools: (typeof import('./catalog'))['getExtendedTools'];

	before(async () => {
		mock.module('../../../../server/api', {
			exports: {
				API: {
					api: {
						typedRoutes: {
							'/api/v1/chat.postMessage': {
								post: {
									tags: ['Chat'],
									requestBody: {
										content: {
											'application/json': {
												schema: {
													oneOf: [
														{
															type: 'object',
															description: 'Post by room id',
															properties: { roomId: { type: 'string' }, text: { type: 'string', nullable: true } },
															required: ['roomId'],
														},
														{
															type: 'object',
															description: 'Post by channel',
															properties: { channel: { type: 'string' }, text: { type: 'string', nullable: true } },
															required: ['channel'],
														},
													],
												},
											},
										},
									},
								},
							},
							'/api/v1/rooms.get': {
								get: {
									tags: ['Rooms'],
									parameters: [
										{
											schema: {
												type: 'object',
												properties: { updatedSince: { type: 'string' } },
												additionalProperties: { type: 'string', nullable: true },
											},
										},
									],
								},
							},
							'/api/v1/channels.create': {
								post: {
									tags: ['Missing Documentation'],
									requestBody: {
										content: {
											'application/json': {
												schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
											},
										},
									},
								},
							},
							'/api/v1/channels.list.joined': {
								get: {
									tags: ['Missing Documentation'],
									parameters: [{ schema: { type: 'object', properties: { count: { type: 'number' } } } }],
								},
							},
							'/api/v1/rooms.isMember': {
								get: {
									tags: ['Rooms'],
									parameters: [
										{
											schema: {
												type: 'object',
												properties: {
													roomId: { type: 'string' },
													userId: { type: 'string' },
													username: { type: 'string' },
												},
												oneOf: [
													{ type: 'object', required: ['roomId', 'userId'] },
													{ type: 'object', required: ['roomId', 'username'] },
												],
												additionalProperties: false,
											},
										},
									],
								},
							},
							'/api/v1/teams.listRoomsOfUser': {
								get: {
									tags: ['Teams'],
									parameters: [
										{
											schema: {
												type: 'object',
												properties: {
													teamId: { type: 'string' },
													teamName: { type: 'string' },
													userId: { type: 'string' },
												},
												oneOf: [
													{ type: 'object', required: ['teamId'] },
													{ type: 'object', required: ['teamName'] },
												],
												required: ['userId'],
												additionalProperties: false,
											},
										},
									],
								},
							},
							'/api/v1/dm.files': {
								get: {
									tags: ['DM'],
									parameters: [
										{
											schema: {
												oneOf: [
													{
														type: 'object',
														properties: { thisIsAnExtremelyLongDiscriminatorNameThatEndsInAlpha: { type: 'string' } },
														required: ['thisIsAnExtremelyLongDiscriminatorNameThatEndsInAlpha'],
													},
													{
														type: 'object',
														properties: { thisIsAnExtremelyLongDiscriminatorNameThatEndsInBeta: { type: 'string' } },
														required: ['thisIsAnExtremelyLongDiscriminatorNameThatEndsInBeta'],
													},
												],
											},
										},
									],
								},
							},
							'/api/v1/rooms.saveDraft': {
								post: {
									tags: [],
									requestBody: {
										content: {
											'application/json': {
												schema: {
													type: 'object',
													description: 'Save a draft',
													properties: { rid: { type: 'string' }, draft: { type: 'string' }, tmid: { type: 'string' } },
													required: ['rid', 'draft'],
													additionalProperties: false,
												},
											},
										},
									},
								},
							},
							'/api/v1/rooms.sendFile': {
								post: {
									tags: ['Rooms'],
									requestBody: {
										content: {
											'application/json': {
												schema: {
													type: 'object',
													description: 'Send a file',
													properties: { rid: { type: 'string' }, fileName: { type: 'string' }, content: { type: 'string' } },
													required: ['rid', 'fileName', 'content'],
													additionalProperties: false,
												},
											},
										},
									},
								},
							},
							'/api/v1/rooms.getFile': {
								get: {
									tags: ['Rooms'],
									parameters: [
										{
											schema: {
												type: 'object',
												description: 'Read a file',
												properties: { fileId: { type: 'string' } },
												required: ['fileId'],
												additionalProperties: false,
											},
										},
									],
								},
							},
							'/api/v1/users.delete': {
								post: {
									tags: ['Users'],
									requestBody: { content: { 'application/json': { schema: { type: 'object' } } } },
								},
							},
							'/api/v1/users.register': {
								post: {
									tags: ['Users'],
									requestBody: {
										content: {
											'application/json': {
												schema: { type: 'object', properties: { username: { type: 'string' } }, required: ['username'] },
											},
										},
									},
								},
							},
						},
					},
				},
			},
		});
		({ getCuratedTools, getExtendedTools } = await import('./catalog'));
	});

	after(() => {
		mock.restoreAll();
	});

	it('creates one curated tool per discriminated request variant', () => {
		const tools = getCuratedTools();

		expect(tools.map(({ name }) => name)).to.deep.equal([
			'post_chat_postMessage_by_roomId',
			'post_chat_postMessage_by_channel',
			'post_channels_create',
			'get_channels_list_joined',
			'get_rooms_get',
		]);
		expect(tools[0]?.inputSchema).to.deep.equal({
			type: 'object',
			description: 'Post by room id',
			properties: { roomId: { type: 'string' }, text: { type: 'string' } },
			required: ['roomId'],
		});
		sinon.assert.match(tools[4]?.inputSchema, { additionalProperties: { type: 'string' } });
	});

	it('only exposes allow-listed routes in the extended catalog', () => {
		const tools = getExtendedTools();

		expect(tools.map(({ name }) => name)).to.include.members([
			'post_chat_postMessage_by_roomId',
			'post_chat_postMessage_by_channel',
			'post_channels_create',
			'get_channels_list_joined',
			'get_rooms_get',
			'get_rooms_isMember_by_roomId_userId',
			'get_rooms_isMember_by_roomId_username',
		]);
		expect(tools.some(({ name }) => name.includes('users_delete'))).to.equal(false);
		expect(tools.some(({ name }) => name.includes('users_register'))).to.equal(false);
	});

	it('exposes rooms.saveDraft only in the extended catalog', () => {
		const tool = getExtendedTools().find(({ name }) => name === 'post_rooms_saveDraft');

		sinon.assert.match(tool, { path: '/api/v1/rooms.saveDraft', method: 'post', description: 'Save a draft' });
		expect(tool?.inputSchema.required).to.deep.equal(['rid', 'draft']);
		expect(getCuratedTools().some(({ name }) => name === 'post_rooms_saveDraft')).to.equal(false);
	});

	it('exposes rooms.sendFile only in the extended catalog', () => {
		const tool = getExtendedTools().find(({ name }) => name === 'post_rooms_sendFile');

		sinon.assert.match(tool, { path: '/api/v1/rooms.sendFile', method: 'post', description: 'Send a file' });
		expect(tool?.inputSchema.required).to.deep.equal(['rid', 'fileName', 'content']);
		expect(getCuratedTools().some(({ name }) => name === 'post_rooms_sendFile')).to.equal(false);
	});

	it('exposes rooms.getFile only in the extended catalog', () => {
		const tool = getExtendedTools().find(({ name }) => name === 'get_rooms_getFile');

		sinon.assert.match(tool, { path: '/api/v1/rooms.getFile', method: 'get', description: 'Read a file' });
		expect(tool?.inputSchema.required).to.deep.equal(['fileId']);
		expect(getCuratedTools().some(({ name }) => name === 'get_rooms_getFile')).to.equal(false);
	});

	it('keeps curated tool names stable when the extended catalog is enabled', () => {
		const extendedNames = new Set(getExtendedTools().map(({ name }) => name));

		expect(getCuratedTools().every(({ name }) => extendedNames.has(name))).to.equal(true);
	});

	it('generates unique valid names when variant discriminators exceed the MCP limit', () => {
		const tools = getExtendedTools();
		const names = tools.map(({ name }) => name);
		const dmFileNames = tools.filter(({ path }) => path === '/api/v1/dm.files').map(({ name }) => name);

		expect(dmFileNames).to.have.lengthOf(2);
		expect(new Set(names).size).to.equal(names.length);
		expect(names.every((name) => name.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(name))).to.equal(true);
	});

	it('preserves parent properties when variants only declare required fields', () => {
		const tools = getExtendedTools().filter(({ name }) => name.startsWith('get_rooms_isMember'));

		for (const { inputSchema } of tools) {
			const properties = inputSchema.properties as Record<string, unknown>;
			for (const requiredProperty of inputSchema.required as string[]) {
				expect(properties).to.have.property(requiredProperty);
			}
		}
	});

	it('preserves shared required fields without changing variant discriminators', () => {
		const tools = getExtendedTools().filter(({ name }) => name.startsWith('get_teams_listRoomsOfUser'));

		expect(tools.map(({ name }) => name)).to.deep.equal(['get_teams_listRoomsOfUser_by_teamId', 'get_teams_listRoomsOfUser_by_teamName']);
		for (const { inputSchema } of tools) {
			expect(inputSchema.required).to.include.members(['userId']);
		}
	});

	it('reuses the generated catalogs between requests', () => {
		expect(getCuratedTools()).to.equal(getCuratedTools());
		expect(getExtendedTools()).to.equal(getExtendedTools());
	});
});

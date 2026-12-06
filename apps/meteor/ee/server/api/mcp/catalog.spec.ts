import { getCuratedTools, getExtendedTools } from './catalog';

jest.mock('../../../../server/api', () => {
	// GET operations come from the real builder, so the specs follow the shape the router actually stores.
	const { buildOperation } = jest.requireActual('@rocket.chat/http-router');
	const get = (path: string, options: Record<string, unknown>) => ({
		get: buildOperation('GET', path, { authRequired: true, ...options }),
	});

	return {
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
					'/api/v1/rooms.get': get('/api/v1/rooms.get', {
						tags: ['Rooms'],
						query: { type: 'object', properties: { updatedSince: { type: 'string' } } },
					}),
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
					'/api/v1/channels.list.joined': get('/api/v1/channels.list.joined', {
						tags: ['Missing Documentation'],
						query: { type: 'object', properties: { count: { type: 'number' } } },
					}),
					'/api/v1/rooms.isMember': get('/api/v1/rooms.isMember', {
						tags: ['Rooms'],
						query: {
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
					}),
					'/api/v1/teams.listRoomsOfUser': get('/api/v1/teams.listRoomsOfUser', {
						tags: ['Teams'],
						query: {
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
					}),
					'/api/v1/chat.syncMessages': get('/api/v1/chat.syncMessages', {
						tags: ['Chat'],
						summary: 'Sync the messages of a room',
						query: {
							type: 'object',
							properties: {
								roomId: { type: 'string', description: 'The room id' },
								count: { type: 'number', nullable: true },
							},
							required: ['roomId'],
							additionalProperties: false,
						},
					}),
					'/api/v1/dm.create': {
						post: {
							tags: ['DM'],
							requestBody: {
								content: {
									'application/json': {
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
								},
							},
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
					'/api/v1/channels.history': get('/api/v1/channels.history', { tags: ['Channels'] }),
					'/api/v1/groups.history': get('/api/v1/groups.history', { tags: ['Groups'] }),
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
	};
});

describe('MCP tool catalog', () => {
	it('creates one curated tool per discriminated request variant', () => {
		const tools = getCuratedTools();

		expect(tools.map(({ name }) => name)).toEqual([
			'post_chat_postMessage_by_roomId',
			'post_chat_postMessage_by_channel',
			'post_channels_create',
			'get_channels_list_joined',
			'get_rooms_get',
		]);
		expect(tools[0]?.inputSchema).toEqual({
			type: 'object',
			description: 'Post by room id',
			properties: { roomId: { type: 'string' }, text: { type: 'string' } },
			required: ['roomId'],
		});
		expect(tools[4]?.inputSchema).toEqual({ type: 'object', properties: { updatedSince: { type: 'string' } } });
	});

	it('only exposes allow-listed routes in the extended catalog', () => {
		const tools = getExtendedTools();

		expect(tools.map(({ name }) => name)).toEqual(
			expect.arrayContaining([
				'post_chat_postMessage_by_roomId',
				'post_chat_postMessage_by_channel',
				'post_channels_create',
				'get_channels_list_joined',
				'get_rooms_get',
				'get_rooms_isMember',
			]),
		);
		expect(tools.some(({ name }) => name.includes('users_delete'))).toBe(false);
		expect(tools.some(({ name }) => name.includes('users_register'))).toBe(false);
	});

	it('exposes rooms.saveDraft only in the extended catalog', () => {
		const tool = getExtendedTools().find(({ name }) => name === 'post_rooms_saveDraft');

		expect(tool).toMatchObject({ path: '/api/v1/rooms.saveDraft', method: 'post', description: 'Save a draft' });
		expect(tool?.inputSchema.required).toEqual(['rid', 'draft']);
		expect(getCuratedTools().some(({ name }) => name === 'post_rooms_saveDraft')).toBe(false);
	});

	it('exposes the bounded history of channels and private groups in the extended catalog', () => {
		const names = getExtendedTools().map(({ name }) => name);

		expect(names).toEqual(expect.arrayContaining(['get_channels_history', 'get_groups_history']));
		expect(getCuratedTools().some(({ name }) => name.endsWith('_history'))).toBe(false);
	});

	it('keeps curated tool names stable when the extended catalog is enabled', () => {
		const extendedNames = new Set(getExtendedTools().map(({ name }) => name));

		expect(getCuratedTools().every(({ name }) => extendedNames.has(name))).toBe(true);
	});

	it('generates unique valid names when variant discriminators exceed the MCP limit', () => {
		const tools = getExtendedTools();
		const names = tools.map(({ name }) => name);
		const dmCreateNames = tools.filter(({ path }) => path === '/api/v1/dm.create').map(({ name }) => name);

		expect(dmCreateNames).toHaveLength(2);
		expect(new Set(names).size).toBe(names.length);
		expect(names.every((name) => name.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(name))).toBe(true);
	});

	it('advertises every query parameter of a GET route', () => {
		const tool = getExtendedTools().find(({ name }) => name === 'get_chat_syncMessages');

		expect(tool?.inputSchema).toEqual({
			type: 'object',
			properties: {
				roomId: { type: 'string', description: 'The room id' },
				count: { type: ['number', 'null'] },
			},
			required: ['roomId'],
			additionalProperties: false,
		});
		expect(tool?.description).toBe('GET /api/v1/chat.syncMessages (Chat)\n\nSync the messages of a room');
	});

	it('merges the query variants of a GET route into one tool', () => {
		const tools = getExtendedTools().filter(({ path }) => path === '/api/v1/teams.listRoomsOfUser' || path === '/api/v1/rooms.isMember');

		expect(tools.map(({ name }) => name)).toEqual(['get_rooms_isMember', 'get_teams_listRoomsOfUser']);
		expect(tools[0]?.inputSchema.properties).toEqual({
			roomId: { type: 'string' },
			userId: { type: 'string' },
			username: { type: 'string' },
		});
		expect(tools[0]?.inputSchema.required).toEqual(['roomId']);
		// The route refuses other keys, and the tool says so.
		expect(tools[0]?.inputSchema.additionalProperties).toBe(false);
		expect(tools[1]?.inputSchema.required).toEqual(['userId']);
	});

	it('leaves other keys allowed when the route query accepts them', () => {
		const tool = getExtendedTools().find(({ name }) => name === 'get_channels_list_joined');

		expect(tool?.inputSchema.properties).toEqual({ count: { type: 'number' } });
		expect(tool?.inputSchema).not.toHaveProperty('additionalProperties');
	});

	it('reuses the generated catalogs between requests', () => {
		expect(getCuratedTools()).toBe(getCuratedTools());
		expect(getExtendedTools()).toBe(getExtendedTools());
	});
});

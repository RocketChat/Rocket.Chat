import { AI_LICENSE_MODULE } from '@rocket.chat/ai-search';
import { LocalBroker, ServiceClass, api } from '@rocket.chat/core-services';
import type { IAuthorization } from '@rocket.chat/core-services';
import type { IAiEngine, IAiEngineObservedSeat, IAiSeat, IRoom } from '@rocket.chat/core-typings';
import type { LicenseManager } from '@rocket.chat/license';
import { mockModel } from '@rocket.chat/models/testing';
import { Hono } from 'hono';

import './aiAgents';
import { API } from '../../../../server/api/api';
import { checkPermissions } from '../../../../server/api/api.helpers';
import type { TypedOptions } from '../../../../server/api/definition';
import { permissionsMiddleware } from '../../../../server/api/v1/middlewares/permissions';
import { removeUserFromRoom } from '../../../../server/lib/rooms/removeUserFromRoom';
import { addUsersToRoomMethod, assertCanAddUsersToRoom } from '../../../../server/meteor-methods/rooms/addUsersToRoom';
import { settings } from '../../../../server/settings/cached';
import { authenticateEngineRequest } from '../../lib/ai-agents/engineCredentials';
import { buildAgentRecord110, parseStoredRecord110 } from '../../lib/ai-agents/recordContract';
import { computeEngineCapacity } from '../../lib/ai-agents/seatValidation';
import { license } from '../v1/middlewares/license';

jest.mock('../../../../server/lib/rooms/removeUserFromRoom', () => ({
	removeUserFromRoom: jest.fn(),
}));

jest.mock('../../../../server/meteor-methods/rooms/addUsersToRoom', () => ({
	assertCanAddUsersToRoom: jest.fn(),
	addUsersToRoomMethod: jest.fn(),
}));

jest.mock('../../../../server/api/api', () => ({
	API: {
		v1: {
			unauthorized: (msg: string) => ({ statusCode: 401, body: { success: false, error: msg } }),
			forbidden: (msg: string) => ({ statusCode: 403, body: { success: false, error: msg } }),
			internalError: () => ({ statusCode: 500, body: { success: false, error: 'Internal server error' } }),
		},
		experimental: {
			get: jest.fn(),
			post: jest.fn(),
			success: jest.fn((result: Record<string, unknown> = {}) => ({ statusCode: 200, body: { ...result, success: true } })),
			failure: jest.fn((error: string, errorType: string) => ({ statusCode: 400, body: { success: false, error, errorType } })),
			forbidden: jest.fn((error: string) => ({ statusCode: 403, body: { success: false, error, errorType: 'error-forbidden' } })),
			notFound: jest.fn((error: string) => ({ statusCode: 404, body: { success: false, error } })),
		},
	},
}));

let aiAgentsEnabledSetting = true;

jest.mock('../../../../server/settings/cached', () => ({
	settings: {
		get: jest.fn((id: string) => {
			if (id === 'AI_Agents_Engine_Credential_Days') {
				return 30;
			}
			if (id === 'AI_Agents_Enabled') {
				return aiAgentsEnabledSetting;
			}
			return undefined;
		}),
	},
}));

type RegisteredRoute = { method: 'GET' | 'POST'; name: string; options: TypedOptions };

const granted = new Set<string>();
const accessibleRooms = new Set<string>();

class AuthorizationDouble
	extends ServiceClass
	implements Pick<IAuthorization, 'hasAllPermission' | 'hasAtLeastOnePermission' | 'canAccessRoom'>
{
	protected name = 'authorization';

	async canAccessRoom(room?: Partial<IRoom>) {
		return Boolean(room?._id && accessibleRooms.has(room._id));
	}

	async hasAllPermission(_userId: string, permissions: string[]) {
		return permissions.every((permission) => granted.has(permission));
	}

	async hasAtLeastOnePermission(_userId: string, permissions: string[]) {
		return permissions.some((permission) => granted.has(permission));
	}
}

const authorization = new AuthorizationDouble();

const registered = (method: RegisteredRoute['method'], calls: unknown[][]): RegisteredRoute[] =>
	calls.map(([name, options]) => ({ method, name: name as string, options: options as TypedOptions }));

const routes: RegisteredRoute[] = [
	...registered('GET', jest.mocked(API.experimental.get).mock.calls),
	...registered('POST', jest.mocked(API.experimental.post).mock.calls),
];

const handled = jest.fn();

const send = (route: RegisteredRoute, { signedIn = true, licensed = true }: { signedIn?: boolean; licensed?: boolean } = {}) => {
	const licenseManager = { hasModule: (module: string) => licensed && module === AI_LICENSE_MODULE } as unknown as LicenseManager;
	const app = new Hono();
	app.use(async (c, next) => {
		c.set('user' as never, (signedIn ? { _id: 'admin-1' } : null) as never);
		await next();
	});
	const options = { ...route.options };
	checkPermissions(options);
	app.use(permissionsMiddleware(options));
	app.use(license(options, licenseManager));
	app.all('/', (c) => {
		handled();
		return c.text('handled');
	});

	return app.request('/', { method: route.method });
};

const requiredPermissions = (route: RegisteredRoute) => route.options.permissionsRequired as string[];

const privilegedAdminRoutes = new Set([
	'ai-agents.engines.link',
	'ai-agents.engines.rotateCredential',
	'ai-agents.engines.revokeCredential',
	'ai-agents.engines.reserveBots',
	'ai-agents.seats.register',
	'ai-agents.seats.retire',
]);

describe('AI agents routes (R06 permission & license matrix)', () => {
	beforeAll(() => {
		api.setBroker(new LocalBroker());
		api.registerService(authorization);
	});

	afterAll(async () => {
		await api.destroyService(authorization);
	});

	beforeEach(() => {
		granted.clear();
		handled.mockClear();
		aiAgentsEnabledSetting = true;
	});

	it('registers all 14 management routes', () => {
		expect(routes.map(({ method, name }) => `${method} ${name}`).sort()).toEqual([
			'GET ai-agents.engines',
			'GET ai-agents.info',
			'GET ai-agents.list',
			'POST ai-agents.create',
			'POST ai-agents.disable',
			'POST ai-agents.enable',
			'POST ai-agents.engines.link',
			'POST ai-agents.engines.reserveBots',
			'POST ai-agents.engines.revokeCredential',
			'POST ai-agents.engines.rotateCredential',
			'POST ai-agents.retry',
			'POST ai-agents.seats.register',
			'POST ai-agents.seats.retire',
			'POST ai-agents.update',
		]);
	});

	it('requires a signed-in user, the AI add-on, and manage-ai-agents on every route', () => {
		for (const route of routes) {
			expect(route.options.authRequired).toBe(true);
			expect(route.options.license).toEqual([AI_LICENSE_MODULE]);
			expect(requiredPermissions(route)).toContain('manage-ai-agents');
		}
	});

	it('requires both manage-ai-agents and edit-privileged-setting on engine and seat admin routes', () => {
		const adminRoutes = routes.filter((route) => privilegedAdminRoutes.has(route.name));
		const nonAdminRoutes = routes.filter((route) => !privilegedAdminRoutes.has(route.name));

		for (const route of adminRoutes) {
			expect(requiredPermissions(route)).toEqual(expect.arrayContaining(['manage-ai-agents', 'edit-privileged-setting']));
		}
		for (const route of nonAdminRoutes) {
			expect(requiredPermissions(route)).toEqual(['manage-ai-agents']);
		}
	});

	it('sets 30/min rate limits on all management POST routes', () => {
		const writeRoutes = routes.filter((route) => route.method === 'POST');
		expect(writeRoutes.length).toBeGreaterThan(0);
		for (const route of writeRoutes) {
			expect(route.options.rateLimiterOptions).toEqual({ numRequestsAllowed: 30, intervalTimeInMS: 60_000 });
		}
	});

	describe.each(routes.map((route) => [`${route.method} ${route.name}`, route] as const))('%s', (_label, route) => {
		it('refuses an anonymous caller', async () => {
			const response = await send(route, { signedIn: false });

			expect(response.status).toBe(401);
			expect(handled).not.toHaveBeenCalled();
		});

		it('refuses a caller without the permission while the add-on is licensed', async () => {
			const response = await send(route);

			expect(response.status).toBe(403);
			expect(handled).not.toHaveBeenCalled();
		});

		it('refuses a caller holding only part of the required permissions', async () => {
			for (const missing of requiredPermissions(route)) {
				granted.clear();
				requiredPermissions(route)
					.filter((permission) => permission !== missing)
					.forEach((permission) => granted.add(permission));

				const response = await send(route);

				expect(response.status).toBe(403);
			}
			expect(handled).not.toHaveBeenCalled();
		});

		it('refuses an authorized caller without the AI add-on', async () => {
			requiredPermissions(route).forEach((permission) => granted.add(permission));

			const response = await send(route, { licensed: false });

			expect(response.status).toBe(400);
			await expect(response.json()).resolves.toMatchObject({ errorType: 'error-action-not-allowed' });
			expect(handled).not.toHaveBeenCalled();
		});

		it('lets an authorized caller through with the AI add-on', async () => {
			requiredPermissions(route).forEach((permission) => granted.add(permission));

			const response = await send(route);

			expect(response.status).toBe(200);
			expect(handled).toHaveBeenCalledTimes(1);
		});
	});
});

describe('AI engine credential & feature-flag routes', () => {
	const aiEngines = {
		insertOne: jest.fn(),
		findOneById: jest.fn(),
		findAllSortedByName: jest.fn(),
		findOneByCredentialId: jest.fn(),
		addCredentialWhileFewerActive: jest.fn(),
		revokeCredentialById: jest.fn(),
	};
	const serverEvents = {
		createAuditServerEvent: jest.fn(),
	};

	const call = async (name: string, params: Record<string, unknown> = {}) => {
		const route = routes.find((candidate) => candidate.name === name);
		const action = (route?.method === 'GET' ? jest.mocked(API.experimental.get) : jest.mocked(API.experimental.post)).mock.calls.find(
			([registeredName]) => registeredName === name,
		)?.[2] as unknown as (this: unknown) => Promise<{ statusCode: number; body: any; headers?: Record<string, string> }>;
		return action.call({
			userId: 'admin-1',
			user: { _id: 'admin-1', username: 'admin' },
			requestIp: '127.0.0.1',
			bodyParams: params,
			queryParams: params,
		});
	};

	beforeAll(() => {
		mockModel('AiEngines', aiEngines);
		mockModel('ServerEvents', serverEvents);
	});

	beforeEach(() => {
		Object.values(aiEngines).forEach((fn) => fn.mockReset());
		serverEvents.createAuditServerEvent.mockReset().mockResolvedValue(undefined);
		aiEngines.insertOne.mockResolvedValue({ insertedId: 'engine-1' });
		aiAgentsEnabledSetting = true;
		jest.mocked(settings.get).mockClear();
	});

	it('links an engine, storing only a verifier, showing the token once uncached, and recording an IDs-only audit event', async () => {
		const before = Date.now();

		const response = await call('ai-agents.engines.link', { name: 'QA engine' });

		expect(response.statusCode).toBe(200);
		expect(response.headers).toEqual({ 'Cache-Control': 'no-store' });
		const { token, id, expiresAt } = response.body.credential;
		const secret = token.split('.')[1];
		const [stored] = aiEngines.insertOne.mock.calls[0] as [IAiEngine];
		expect(JSON.stringify(stored)).not.toContain(secret);
		expect(stored).toMatchObject({ name: 'QA engine', createdBy: 'admin-1', credentials: [{ id }] });
		expect(response.body.engine.credentials).toEqual([{ id, createdAt: expect.any(Date), expiresAt }]);
		expect(expiresAt.getTime() - before).toBeGreaterThanOrEqual(30 * 24 * 60 * 60 * 1000 - 1000);

		expect(serverEvents.createAuditServerEvent).toHaveBeenCalledWith(
			'ai-agent.changed',
			{ action: 'engine.link', engineId: stored._id, credentialId: id },
			expect.objectContaining({ type: 'user', _id: 'admin-1' }),
		);
		expect(JSON.stringify(serverEvents.createAuditServerEvent.mock.calls[0])).not.toContain(secret);
		expect(JSON.stringify(serverEvents.createAuditServerEvent.mock.calls[0])).not.toContain('QA engine');

		aiEngines.findOneByCredentialId.mockResolvedValue(stored);
		await expect(authenticateEngineRequest(new Headers({ authorization: `Bearer ${token}` }))).resolves.toEqual({
			engineId: stored._id,
			credentialId: id,
		});
	});

	it('adds a second credential with a new token, uncached', async () => {
		aiEngines.addCredentialWhileFewerActive.mockResolvedValue({ modifiedCount: 1 });

		const response = await call('ai-agents.engines.rotateCredential', { engineId: 'engine-1' });

		expect(response.statusCode).toBe(200);
		expect(response.headers).toEqual({ 'Cache-Control': 'no-store' });
		const [engineId, credential, limit] = aiEngines.addCredentialWhileFewerActive.mock.calls[0];
		expect(engineId).toBe('engine-1');
		expect(limit).toMatchObject({ maxActive: 2 });
		expect(credential.id).toBe(response.body.credential.id);
		expect(JSON.stringify(credential)).not.toContain(response.body.credential.token.split('.')[1]);
	});

	it('refuses a rotation that would leave more than two active credentials', async () => {
		aiEngines.addCredentialWhileFewerActive.mockResolvedValue({ modifiedCount: 0 });

		const response = await call('ai-agents.engines.rotateCredential', { engineId: 'engine-1' });

		expect(response.statusCode).toBe(400);
		expect(response.body).not.toHaveProperty('credential');
	});

	it('revokes an active credential and refuses one that is unknown or already revoked', async () => {
		aiEngines.revokeCredentialById.mockResolvedValueOnce({ modifiedCount: 1 }).mockResolvedValueOnce({ modifiedCount: 0 });

		await expect(call('ai-agents.engines.revokeCredential', { engineId: 'engine-1', credentialId: 'cred-a' })).resolves.toMatchObject({
			statusCode: 200,
		});
		await expect(call('ai-agents.engines.revokeCredential', { engineId: 'engine-1', credentialId: 'cred-a' })).resolves.toMatchObject({
			statusCode: 400,
		});
	});

	it('lists engines without any credential verifier even while AI_Agents_Enabled is false', async () => {
		aiAgentsEnabledSetting = false;
		const now = new Date();
		aiEngines.findAllSortedByName.mockReturnValue({
			toArray: async () => [
				{
					_id: 'engine-1',
					name: 'QA engine',
					createdAt: now,
					credentials: [{ id: 'cred-a', verifier: 'ab'.repeat(32), createdAt: now, expiresAt: now }],
				},
			],
		});

		const response = await call('ai-agents.engines');

		expect(response.statusCode).toBe(200);
		expect(JSON.stringify(response.body)).not.toContain('verifier');
		expect(response.body.engines).toEqual([
			{ _id: 'engine-1', name: 'QA engine', createdAt: now, credentials: [{ id: 'cred-a', createdAt: now, expiresAt: now }] },
		]);
	});

	it('refuses list, info, create, retry, update, enable, and disable when AI_Agents_Enabled is false', async () => {
		aiAgentsEnabledSetting = false;

		for (const name of [
			'ai-agents.list',
			'ai-agents.info',
			'ai-agents.create',
			'ai-agents.retry',
			'ai-agents.update',
			'ai-agents.enable',
			'ai-agents.disable',
		]) {
			const response = await call(name, { agentId: 'a1' });
			expect(response.statusCode).toBe(400);
			expect(response.body.errorType).toBe('error-ai-agents-disabled');
		}
	});
});

/**
 * Seat tools through the management API: each case calls the registered route action with the real lifecycle code over
 * model doubles, and checks the request against the route's body schema and the answer against its response schema.
 * Every case marked "parent:" behaves differently on 14614063b, where a built-in docs-only list decided seat tools.
 */
describe('seat tools come from the engine report (management API)', () => {
	const SKILLS_COMMIT = '438544159fd6359527759d2a97dd227ae9f6c58c';
	const ROUTE = 'openrouter/openai/gpt-4o-mini';
	const TOOL_NAMES: Record<string, string> = { docs_search: 'Docs search', docs_read: 'Docs page', weather_get: 'Weather' };

	const models = {
		AiEngines: { findOneById: jest.fn(), findAllSortedByName: jest.fn() },
		AiSeats: {
			findByEngineId: jest.fn(),
			findOneBySeatId: jest.fn(),
			findAllSortedBySeatId: jest.fn(),
			registerSeat: jest.fn(),
			claimSeat: jest.fn(),
			retireSeat: jest.fn(),
		},
		AiAgents: {
			findOneById: jest.fn(),
			findOneBySeatId: jest.fn(),
			findAllSortedByCreatedAt: jest.fn(),
			insertOne: jest.fn(),
			deleteOneUncommittedById: jest.fn(),
			allocateVersionById: jest.fn(),
			setHeadVersionById: jest.fn(),
		},
		AiAgentRevisions: { insertOne: jest.fn(), findOneByAgentIdAndVersion: jest.fn() },
		Rooms: { findOneById: jest.fn() },
		Users: { findOneById: jest.fn(), activateReservedAgentBot: jest.fn() },
		Subscriptions: { findOneBannedSubscription: jest.fn(), findOneByRoomIdAndUserId: jest.fn(), findByUserId: jest.fn() },
		ServerEvents: { createAuditServerEvent: jest.fn() },
	};

	const observedSeat = (seatId: string, overrides: Partial<IAiEngineObservedSeat> = {}): IAiEngineObservedSeat => ({
		seatId,
		botId: `bot-${seatId}`,
		state: 'provisioned',
		availability: 'unavailable',
		reason: 'seat-provisioned',
		allowedRooms: ['room-general'],
		acceptedVersion: 0,
		poisonFloor: 0,
		identity120Seen: false,
		admittedQuestionSeen: false,
		...overrides,
	});

	const freshAt = () => new Date(Date.now() - 5_000);

	/** A 1.2.0 report: the engine names each seat's tools. */
	const engine120 = (
		seatTools: { seatId: string; allowedTools: string[] }[],
		seats: IAiEngineObservedSeat[] = [],
		lastReportAt: Date = freshAt(),
	): IAiEngine => {
		const tools = [...new Set(seatTools.flatMap((entry) => entry.allowedTools))].sort();
		return {
			_id: 'eng-1',
			_updatedAt: lastReportAt,
			name: 'QA engine',
			credentials: [],
			createdBy: 'admin-1',
			createdAt: lastReportAt,
			lastReportAt,
			observed: {
				contractVersion: '1.2.0',
				workspaceId: 'ws-1',
				reportedAt: lastReportAt,
				catalogue: {
					tools,
					toolEntries: tools.map((id) => ({ id, name: TOOL_NAMES[id] ?? id, effect: 'read' as const })),
					skillsCommit: SKILLS_COMMIT,
					skills: ['public-docs'],
					modelRoutes: [ROUTE],
				},
				seats,
				seatTools,
			},
		};
	};

	const seatDoc = (seatId: string, overrides: Partial<IAiSeat> = {}): IAiSeat => ({
		_id: `doc-${seatId}`,
		_updatedAt: new Date(),
		engineId: 'eng-1',
		seatId,
		botUserId: `bot-${seatId}`,
		allowedRoomIds: ['room-general'],
		allowedToolIds: ['docs_search', 'docs_read', 'weather_get'],
		allowedRouteIds: [ROUTE],
		registeredBy: 'admin-1',
		registeredAt: new Date(),
		state: 'registered',
		...overrides,
	});

	const callRoute = async (name: string, params: Record<string, unknown> = {}) => {
		const route = routes.find((candidate) => candidate.name === name);
		const options = route?.options as unknown as {
			body?: (value: unknown) => boolean;
			response: Record<number, ((value: unknown) => boolean) | undefined>;
		};
		if (route?.method === 'POST') {
			expect(options.body?.(params)).toBe(true);
		}
		const action = (route?.method === 'GET' ? jest.mocked(API.experimental.get) : jest.mocked(API.experimental.post)).mock.calls.find(
			([registeredName]) => registeredName === name,
		)?.[2] as unknown as (this: unknown) => Promise<{ statusCode: number; body: any }>;
		const response = await action.call({
			userId: 'admin-1',
			user: { _id: 'admin-1', username: 'admin' },
			requestIp: '127.0.0.1',
			bodyParams: params,
			queryParams: params,
		});
		const validate = options.response[response.statusCode] as ((value: unknown) => boolean) & { errors?: unknown };
		const valid = validate?.(response.body);
		expect({ statusCode: response.statusCode, valid, errors: validate?.errors ?? null, body: response.body }).toMatchObject({
			valid: true,
		});
		return response;
	};

	const registerBody = (allowedToolIds: string[]) => ({
		engineId: 'eng-1',
		seatId: 'seat-1',
		botUserId: 'bot-seat-1',
		allowedRoomIds: ['room-general'],
		allowedToolIds,
		allowedRouteIds: [ROUTE],
	});
	const agentBody = (tools: string[]) => ({
		name: 'Docs Helper',
		instructions: 'Answer from public docs only.',
		rooms: ['room-general'],
		tools,
		modelRoute: ROUTE,
	});

	// The permission matrix above stops its authorization double when it finishes; this block needs its own.
	const roomAuthorization = new AuthorizationDouble();

	beforeAll(() => {
		api.registerService(roomAuthorization);
		for (const [name, double] of Object.entries(models)) {
			mockModel(name as 'AiEngines', double as never);
		}
	});

	afterAll(async () => {
		await api.destroyService(roomAuthorization);
	});

	beforeEach(() => {
		for (const double of Object.values(models)) {
			Object.values(double).forEach((fn) => fn.mockReset());
		}
		accessibleRooms.clear();
		accessibleRooms.add('room-general');
		aiAgentsEnabledSetting = true;
		jest.mocked(assertCanAddUsersToRoom).mockReset().mockResolvedValue(undefined);
		jest.mocked(addUsersToRoomMethod).mockReset().mockResolvedValue(true);
		jest.mocked(removeUserFromRoom).mockReset().mockResolvedValue(undefined);
		models.Rooms.findOneById.mockImplementation(async (rid: string) => ({ _id: rid, name: rid.replace('room-', ''), t: 'c' }));
		models.Users.findOneById.mockImplementation(async (uid: string) => ({
			_id: uid,
			username: uid,
			type: 'bot',
			roles: ['bot'],
			active: false,
			aiAgents: { engineId: 'eng-1' },
		}));
		models.Users.activateReservedAgentBot.mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });
		models.Subscriptions.findOneBannedSubscription.mockResolvedValue(null);
		models.Subscriptions.findOneByRoomIdAndUserId.mockResolvedValue({ _id: 'sub-1' });
		models.Subscriptions.findByUserId.mockReturnValue({ toArray: async () => [] });
		models.ServerEvents.createAuditServerEvent.mockResolvedValue(undefined);
		models.AiSeats.registerSeat.mockResolvedValue({ insertedId: 'doc-seat-1' });
		models.AiSeats.claimSeat.mockResolvedValue({ modifiedCount: 1 });
		models.AiAgents.findOneBySeatId.mockResolvedValue(null);
		models.AiAgents.insertOne.mockResolvedValue({ insertedId: 'agent-1' });
		models.AiAgents.allocateVersionById.mockResolvedValue(1764028800001);
		models.AiAgents.setHeadVersionById.mockResolvedValue({ modifiedCount: 1 });
		models.AiAgentRevisions.insertOne.mockResolvedValue({ insertedId: 'rev-1' });
	});

	describe('ai-agents.seats.register', () => {
		// seat-1 is not in the report's `seats` (not registered here yet); its ceiling lives in `seatTools`.
		const SEAT_TOOLS = [
			{ seatId: 'seat-1', allowedTools: ['docs_search', 'weather_get'] },
			{ seatId: 'seat-2', allowedTools: ['docs_read'] },
		];

		it('registers a seat with a tool only the engine knows about (parent: weather_get refused)', async () => {
			models.AiEngines.findOneById.mockResolvedValue(engine120(SEAT_TOOLS));

			const response = await callRoute('ai-agents.seats.register', registerBody(['docs_search', 'weather_get']));

			expect(response.statusCode).toBe(200);
			expect(response.body.seat.allowedToolIds).toEqual(['docs_search', 'weather_get']);
		});

		it.each([
			['a tool the engine published only for another seat', () => engine120(SEAT_TOOLS), ['docs_read'], 'error-ai-tool-not-allowed'],
			[
				'a seat a later report no longer names',
				() => engine120([{ seatId: 'seat-2', allowedTools: ['docs_search'] }]),
				['docs_search'],
				'error-ai-tool-not-allowed',
			],
			['no report, even with no tools', () => ({ ...engine120(SEAT_TOOLS), observed: undefined }), [], 'error-ai-engine-report-stale'],
			[
				'a stale report, even with no tools',
				() => engine120(SEAT_TOOLS, [], new Date(Date.now() - 121_000)),
				[],
				'error-ai-engine-report-stale',
			],
			['no report, with tools', () => ({ ...engine120(SEAT_TOOLS), observed: undefined }), ['docs_search'], 'error-ai-engine-report-stale'],
		])('refuses %s and registers nothing (parent: registered)', async (_label, engine, tools, errorType) => {
			models.AiEngines.findOneById.mockResolvedValue(engine());

			const response = await callRoute('ai-agents.seats.register', registerBody(tools));

			expect(response).toMatchObject({ statusCode: 400, body: { errorType } });
			expect(models.AiSeats.registerSeat).not.toHaveBeenCalled();
		});

		it('takes catalogue.tools as every seat ceiling on a 1.1.0 report, not the old docs list (parent: both reversed)', async () => {
			const legacy = engine120([{ seatId: 'other-seat', allowedTools: ['docs_search', 'weather_get'] }]);
			legacy.observed = { ...(legacy.observed as NonNullable<IAiEngine['observed']>), contractVersion: '1.1.0', seatTools: undefined };
			delete legacy.observed.catalogue.toolEntries;
			models.AiEngines.findOneById.mockResolvedValue(legacy);

			await expect(callRoute('ai-agents.seats.register', registerBody(['weather_get']))).resolves.toMatchObject({ statusCode: 200 });
			await expect(callRoute('ai-agents.seats.register', registerBody(['docs_read']))).resolves.toMatchObject({
				statusCode: 400,
				body: { errorType: 'error-ai-tool-not-allowed' },
			});
			expect(models.AiSeats.registerSeat).toHaveBeenCalledTimes(1);
		});
	});

	describe('ai-agents.create', () => {
		const withSeat = (seatTools: { seatId: string; allowedTools: string[] }[], registry?: string[]) => {
			models.AiEngines.findOneById.mockResolvedValue(engine120(seatTools, [observedSeat('seat-1')]));
			models.AiSeats.findByEngineId.mockReturnValue({
				toArray: async () => [seatDoc('seat-1', registry ? { allowedToolIds: registry } : {})],
			});
		};

		it('refuses a tool the engine offers the seat but its registry entry does not list', async () => {
			withSeat([{ seatId: 'seat-1', allowedTools: ['docs_search', 'docs_read'] }], ['docs_search', 'weather_get']);

			const response = await callRoute('ai-agents.create', { engineId: 'eng-1', ...agentBody(['docs_read']) });

			expect(response).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-no-seat-offers-all-tools' } });
			expect(models.AiSeats.claimSeat).not.toHaveBeenCalled();
		});

		it('publishes an agent with a tool only the engine knows about (parent: weather_get refused)', async () => {
			withSeat([{ seatId: 'seat-1', allowedTools: ['docs_search', 'weather_get'] }]);

			const response = await callRoute('ai-agents.create', { engineId: 'eng-1', ...agentBody(['weather_get']) });

			expect(response.statusCode).toBe(200);
			expect(response.body.agent.tools).toEqual(['weather_get']);
		});

		it.each([
			[
				'a tool published only for another seat',
				[
					{ seatId: 'seat-1', allowedTools: ['docs_search', 'weather_get'] },
					{ seatId: 'seat-2', allowedTools: ['docs_read'] },
				],
				'error-ai-no-seat-offers-all-tools',
			],
			['a tool the engine never published', [{ seatId: 'seat-1', allowedTools: ['docs_search'] }], 'error-ai-tool-not-allowed'],
		])('refuses %s before claiming a seat (parent: docs_read published)', async (_label, seatTools, errorType) => {
			withSeat(seatTools);

			const response = await callRoute('ai-agents.create', { engineId: 'eng-1', ...agentBody(['docs_read']) });

			expect(response).toMatchObject({ statusCode: 400, body: { errorType } });
			expect(models.AiAgents.insertOne).not.toHaveBeenCalled();
			expect(models.AiSeats.claimSeat).not.toHaveBeenCalled();
		});
	});

	describe('ai-agents.retry', () => {
		const withClaimedSeat = (offered: string[]) => {
			models.AiAgents.findOneById.mockResolvedValue({
				_id: 'agent-1',
				engineId: 'eng-1',
				seatId: 'seat-1',
				claim: '11111111-2222-4333-8444-555555555555',
				lastVersion: 0,
				createdAt: new Date(),
			});
			models.AiSeats.findOneBySeatId.mockResolvedValue(seatDoc('seat-1', { state: 'claimed', agentId: 'agent-1', claimedAt: new Date() }));
			models.AiEngines.findOneById.mockResolvedValue(
				engine120([{ seatId: 'seat-1', allowedTools: offered }], [observedSeat('seat-1', { state: 'claimed' })]),
			);
		};

		it('publishes with a tool only the engine knows about (parent: weather_get refused)', async () => {
			withClaimedSeat(['weather_get']);

			const response = await callRoute('ai-agents.retry', { agentId: 'agent-1', ...agentBody(['weather_get']) });

			expect(response.statusCode).toBe(200);
			expect(response.body.agent.tools).toEqual(['weather_get']);
		});

		it('refuses a tool the engine withdrew from the claimed seat without activating the bot (parent: published)', async () => {
			withClaimedSeat(['docs_search']);

			const response = await callRoute('ai-agents.retry', { agentId: 'agent-1', ...agentBody(['docs_read']) });

			expect(response).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-tool-not-allowed' } });
			expect(models.Users.activateReservedAgentBot).not.toHaveBeenCalled();
		});
	});

	describe('ai-agents.list tool options', () => {
		const activeBots = () =>
			models.Users.findOneById.mockImplementation(async (uid: string) => ({
				_id: uid,
				username: uid,
				type: 'bot',
				roles: ['bot'],
				active: true,
				aiAgents: { engineId: 'eng-1', activatedAt: new Date() },
			}));

		it('offers only tools of seats this person can claim, cut to each seat registry, by engine name', async () => {
			// Each excluded tool belongs to exactly one rule, so dropping any rule changes the expected pool.
			const published = buildAgentRecord110({
				id: 'seat-3',
				version: 100,
				updatedAt: new Date().toISOString(),
				name: 'Docs Helper',
				instructions: 'Answer from public docs only.',
				model: { provider: 'openrouter', id: 'openai/gpt-4o-mini' },
				tools: ['docs_search', 'weather_get'],
				skills: { commit: SKILLS_COMMIT, ids: [] },
				status: 'published',
				chat: { claim: '11111111-2222-4333-8444-555555555555', rooms: ['room-general'] },
			});
			models.AiEngines.findAllSortedByName.mockReturnValue({
				toArray: async () => [
					engine120(
						[
							{ seatId: 'seat-1', allowedTools: ['docs_search', 'weather_get', 'web_fetch'] },
							{ seatId: 'seat-2', allowedTools: ['docs_read'] },
							{ seatId: 'seat-3', allowedTools: ['calendar_get', 'docs_search'] },
							{ seatId: 'seat-5', allowedTools: ['news_get'] },
						],
						// seat-5 is registered here but the engine has not confirmed it (absent from `seats`).
						[
							observedSeat('seat-1'),
							observedSeat('seat-2', { allowedRooms: ['room-hidden'] }),
							observedSeat('seat-3', { state: 'claimed', acceptedVersion: 100 }),
						],
					),
				],
			});
			models.AiSeats.findAllSortedBySeatId.mockReturnValue({
				toArray: async () => [
					// Free and usable; its registry leaves out web_fetch, which the engine offers.
					seatDoc('seat-1', { allowedToolIds: ['docs_search', 'weather_get'] }),
					// Free, but only on a channel this person cannot use.
					seatDoc('seat-2', { allowedRoomIds: ['room-hidden'], allowedToolIds: ['docs_read'] }),
					// Claimed by agent-3.
					seatDoc('seat-3', { state: 'claimed', agentId: 'agent-3', allowedToolIds: ['calendar_get', 'docs_search'] }),
					// Registered and usable, but not confirmed by the engine.
					seatDoc('seat-5', { allowedToolIds: ['news_get'] }),
				],
			});
			models.AiAgents.findAllSortedByCreatedAt.mockReturnValue({
				toArray: async () => [
					{
						_id: 'agent-3',
						engineId: 'eng-1',
						seatId: 'seat-3',
						claim: '11111111-2222-4333-8444-555555555555',
						lastVersion: 100,
						headVersion: 100,
						status: 'published',
						createdAt: new Date(),
					},
				],
			});
			models.AiAgentRevisions.findOneByAgentIdAndVersion.mockResolvedValue({ bytes: published.binary, digest: published.digest });
			activeBots();

			const response = await callRoute('ai-agents.list');

			expect(response.statusCode).toBe(200);
			expect(response.body.engines[0].toolOptions).toEqual([
				{ id: 'docs_search', name: 'Docs search' },
				{ id: 'weather_get', name: 'Weather' },
			]);
			// agent-3's own seat is on a channel this person can use: its seat tools, plus its tool the engine withdrew.
			expect(response.body.agents[0].toolOptions).toEqual([
				{ id: 'calendar_get', name: 'calendar_get' },
				{ id: 'docs_search', name: 'Docs search' },
				{ id: 'weather_get', name: 'Weather', withdrawn: true },
			]);
		});

		it('does not reveal the tools of an agent seat whose channels this person cannot use', async () => {
			models.AiEngines.findAllSortedByName.mockReturnValue({
				toArray: async () => [
					engine120(
						[{ seatId: 'seat-4', allowedTools: ['weather_get'] }],
						[observedSeat('seat-4', { state: 'claimed', allowedRooms: ['room-hidden'] })],
					),
				],
			});
			models.AiSeats.findAllSortedBySeatId.mockReturnValue({
				toArray: async () => [
					seatDoc('seat-4', { state: 'claimed', agentId: 'agent-4', allowedRoomIds: ['room-hidden'], allowedToolIds: ['weather_get'] }),
				],
			});
			// An incomplete agent: claimed seat, nothing published yet.
			models.AiAgents.findAllSortedByCreatedAt.mockReturnValue({
				toArray: async () => [
					{
						_id: 'agent-4',
						engineId: 'eng-1',
						seatId: 'seat-4',
						claim: '11111111-2222-4333-8444-555555555555',
						lastVersion: 0,
						createdAt: new Date(),
					},
				],
			});
			activeBots();

			const response = await callRoute('ai-agents.list');

			expect(response.statusCode).toBe(200);
			expect(response.body.agents[0]).toMatchObject({ _id: 'agent-4', tools: [], toolOptions: [] });
			expect(response.body.engines[0].toolOptions).toEqual([]);
			expect(JSON.stringify(response.body)).not.toContain('weather_get');
		});
	});

	describe('ai-agents.update and ai-agents.enable (slice 1 lifecycle)', () => {
		const CLAIM = '11111111-2222-4333-8444-555555555555';

		const setupExistingAgent = ({
			status = 'published',
			allowedRooms = ['room-general', 'room-support'],
			offeredTools = ['docs_search', 'weather_get'],
			currentTools = ['docs_search'],
			currentRooms = ['room-general'],
			headVersion = 100,
		}: {
			status?: 'published' | 'disabled';
			allowedRooms?: string[];
			offeredTools?: string[];
			currentTools?: string[];
			currentRooms?: string[];
			headVersion?: number;
		} = {}) => {
			const revision = buildAgentRecord110({
				id: 'seat-1',
				version: headVersion,
				updatedAt: new Date().toISOString(),
				name: 'Docs Helper',
				instructions: 'Original instructions.',
				model: { provider: 'openrouter', id: 'openai/gpt-4o-mini' },
				tools: currentTools,
				skills: { commit: SKILLS_COMMIT, ids: ['public-docs'] },
				status,
				chat: { claim: CLAIM, rooms: currentRooms },
			});
			models.AiAgents.findOneById.mockResolvedValue({
				_id: 'agent-1',
				engineId: 'eng-1',
				seatId: 'seat-1',
				claim: CLAIM,
				lastVersion: headVersion,
				headVersion,
				status,
				createdAt: new Date(),
			});
			models.AiSeats.findOneBySeatId.mockResolvedValue(
				seatDoc('seat-1', {
					state: 'claimed',
					agentId: 'agent-1',
					allowedRoomIds: allowedRooms,
					allowedToolIds: offeredTools,
					claimedAt: new Date(),
				}),
			);
			models.AiEngines.findOneById.mockResolvedValue(
				engine120(
					[{ seatId: 'seat-1', allowedTools: offeredTools }],
					[
						observedSeat('seat-1', {
							state: 'claimed',
							allowedRooms,
							acceptedVersion: headVersion,
							reason: status === 'disabled' ? 'record-disabled' : 'ready',
						}),
					],
				),
			);
			models.AiAgentRevisions.findOneByAgentIdAndVersion.mockResolvedValue({
				agentId: 'agent-1',
				version: headVersion,
				bytes: revision.binary,
				digest: revision.digest,
				status,
			});
			models.Users.findOneById.mockResolvedValue({
				_id: 'bot-seat-1',
				username: 'bot-seat-1',
				type: 'bot',
				roles: ['bot'],
				active: true,
				aiAgents: { engineId: 'eng-1', activatedAt: new Date() },
			});
			models.AiAgents.allocateVersionById.mockResolvedValue(headVersion + 1);
		};

		it('publishes a newer revision with updated instructions, rooms and tools while keeping identity and bot', async () => {
			accessibleRooms.add('room-support');
			setupExistingAgent();
			models.Subscriptions.findOneByRoomIdAndUserId
				.mockResolvedValueOnce({ _id: 'sub-general' })
				.mockResolvedValueOnce({ _id: 'sub-general' })
				.mockResolvedValueOnce(null)
				.mockResolvedValueOnce({ _id: 'sub-support' });
			models.Subscriptions.findByUserId.mockReturnValue({
				toArray: async () => [{ rid: 'room-general' }, { rid: 'room-support' }],
			});

			const response = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 100,
				instructions: 'Updated instructions for support and general.',
				rooms: ['room-general', 'room-support'],
				tools: ['docs_search', 'weather_get'],
			});

			expect(response.statusCode).toBe(200);
			expect(response.body.version).toBe(101);
			expect(response.body.agent).toMatchObject({
				_id: 'agent-1',
				seatId: 'seat-1',
				headVersion: 101,
				status: 'published',
				name: 'Docs Helper',
				rooms: ['room-general', 'room-support'],
				tools: ['docs_search', 'weather_get'],
				modelRoute: ROUTE,
			});
			expect(models.AiAgents.insertOne).not.toHaveBeenCalled();
			expect(models.AiSeats.claimSeat).not.toHaveBeenCalled();
			expect(addUsersToRoomMethod).toHaveBeenCalledWith(
				'admin-1',
				{ rid: 'room-support', users: ['bot-seat-1'] },
				{ _id: 'admin-1', username: 'admin' },
			);
			expect(models.AiAgents.setHeadVersionById).toHaveBeenCalledWith('agent-1', 100, { version: 101, status: 'published' });

			const insertedRev = models.AiAgentRevisions.insertOne.mock.calls[0][0];
			const parsed = parseStoredRecord110(insertedRev.bytes);
			expect(parsed).toMatchObject({
				id: 'seat-1',
				version: 101,
				name: 'Docs Helper',
				instructions: 'Updated instructions for support and general.',
				tools: ['docs_search', 'weather_get'],
				status: 'published',
				chat: { claim: CLAIM, rooms: ['room-general', 'room-support'] },
			});
			expect(insertedRev.action).toBe('update');

			const auditJson = JSON.stringify(models.ServerEvents.createAuditServerEvent.mock.calls[0]);
			expect(auditJson).toContain('agent.update');
			expect(auditJson).not.toContain('Updated instructions');
		});

		it('refuses a stale expectedVersion on update and enable with no revision or membership write', async () => {
			setupExistingAgent({ status: 'published', headVersion: 101 });

			const staleUpdate = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 100,
				instructions: 'Stale overwrite attempt.',
				rooms: ['room-general'],
				tools: ['docs_search'],
			});
			expect(staleUpdate).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-head-conflict' } });

			setupExistingAgent({ status: 'disabled', headVersion: 105 });
			const staleEnable = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 104 });
			expect(staleEnable).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-head-conflict' } });

			expect(models.AiAgentRevisions.insertOne).not.toHaveBeenCalled();
			expect(models.AiAgents.setHeadVersionById).not.toHaveBeenCalled();
			expect(models.Users.activateReservedAgentBot).not.toHaveBeenCalled();
			expect(addUsersToRoomMethod).not.toHaveBeenCalled();
			expect(removeUserFromRoom).not.toHaveBeenCalled();
		});

		it('reconciles room membership by leaving dropped rooms on published edit, keeping disabled edits passive until Turn on', async () => {
			accessibleRooms.add('room-support');
			setupExistingAgent({
				status: 'published',
				allowedRooms: ['room-general', 'room-support'],
				currentRooms: ['room-general', 'room-support'],
				headVersion: 100,
			});
			models.Subscriptions.findByUserId.mockReturnValue({
				toArray: async () => [{ rid: 'room-general' }, { rid: 'room-support' }],
			});
			models.Subscriptions.findOneByRoomIdAndUserId.mockImplementation(async (rid: string) =>
				rid === 'room-support' ? { _id: 'sub-support' } : null,
			);

			const dropped = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 100,
				instructions: 'Support channel only.',
				rooms: ['room-support'],
				tools: ['docs_search'],
			});
			expect(dropped.statusCode).toBe(200);
			expect(removeUserFromRoom).toHaveBeenCalledWith(
				'room-general',
				expect.objectContaining({ _id: 'bot-seat-1' }),
				expect.objectContaining({ byUser: { _id: 'admin-1', username: 'admin' } }),
			);

			// Disabled edit drops a room without touching membership; Turn on then reconciles membership to the revision.
			jest.mocked(removeUserFromRoom).mockClear();
			jest.mocked(addUsersToRoomMethod).mockClear();
			setupExistingAgent({
				status: 'disabled',
				allowedRooms: ['room-general', 'room-support'],
				currentRooms: ['room-general', 'room-support'],
				headVersion: 101,
			});
			const disabledEdit = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 101,
				instructions: 'Disabled edit dropping general.',
				rooms: ['room-support'],
				tools: ['docs_search'],
			});
			expect(disabledEdit.statusCode).toBe(200);
			expect(removeUserFromRoom).not.toHaveBeenCalled();
			expect(addUsersToRoomMethod).not.toHaveBeenCalled();

			setupExistingAgent({
				status: 'disabled',
				allowedRooms: ['room-general', 'room-support'],
				currentRooms: ['room-support'],
				headVersion: 102,
			});
			models.Subscriptions.findByUserId.mockReturnValue({
				toArray: async () => [{ rid: 'room-general' }, { rid: 'room-support' }],
			});
			models.Subscriptions.findOneByRoomIdAndUserId.mockImplementation(async (rid: string) =>
				rid === 'room-support' ? { _id: 'sub-support' } : null,
			);

			const enabled = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 102 });
			expect(enabled.statusCode).toBe(200);
			expect(removeUserFromRoom).toHaveBeenCalledWith(
				'room-general',
				expect.objectContaining({ _id: 'bot-seat-1' }),
				expect.objectContaining({ byUser: { _id: 'admin-1', username: 'admin' } }),
			);
		});

		it('keeps hidden rooms unchanged on edit while refusing to add an inaccessible room', async () => {
			setupExistingAgent({
				status: 'published',
				allowedRooms: ['room-general', 'room-hidden', 'room-secret'],
				currentRooms: ['room-general', 'room-hidden'],
				headVersion: 100,
			});
			models.Subscriptions.findByUserId.mockReturnValue({
				toArray: async () => [{ rid: 'room-general' }, { rid: 'room-hidden' }],
			});

			// Caller can see only room-general; editing instructions keeps room-hidden unchanged even if omitted from request.
			const updated = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 100,
				instructions: 'Updated instructions while hidden room stays.',
				rooms: ['room-general'],
				tools: ['docs_search'],
			});
			expect(updated.statusCode).toBe(200);
			expect(updated.body.agent.rooms).toEqual(['room-general', 'room-hidden']);

			// Adding room-secret, which the caller cannot access, is still refused with 403.
			setupExistingAgent({
				status: 'published',
				allowedRooms: ['room-general', 'room-hidden', 'room-secret'],
				currentRooms: ['room-general', 'room-hidden'],
				headVersion: 101,
			});
			const denied = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 101,
				instructions: 'Try to add hidden room.',
				rooms: ['room-general', 'room-secret'],
				tools: ['docs_search'],
			});
			expect(denied.statusCode).toBe(403);
		});

		it('refuses an edit outside the seat allowed tools or rooms without writing a revision', async () => {
			accessibleRooms.add('room-other');
			setupExistingAgent({ allowedRooms: ['room-general'], offeredTools: ['docs_search'] });

			const badTool = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 100,
				instructions: 'Updated instructions.',
				rooms: ['room-general'],
				tools: ['docs_read'],
			});
			expect(badTool).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-tool-not-allowed' } });

			const badRoom = await callRoute('ai-agents.update', {
				agentId: 'agent-1',
				expectedVersion: 100,
				instructions: 'Updated instructions.',
				rooms: ['room-other'],
				tools: ['docs_search'],
			});
			expect(badRoom).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-room-not-allowed' } });

			expect(models.AiAgentRevisions.insertOne).not.toHaveBeenCalled();
			expect(models.AiAgents.setHeadVersionById).not.toHaveBeenCalled();
			expect(addUsersToRoomMethod).not.toHaveBeenCalled();
		});

		it('turns on a disabled agent by publishing a newer active revision while retry still refuses it', async () => {
			setupExistingAgent({ status: 'disabled', allowedRooms: ['room-general'], headVersion: 105 });

			const retryRefused = await callRoute('ai-agents.retry', {
				agentId: 'agent-1',
				...agentBody(['docs_search']),
			});
			expect(retryRefused).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-agent-already-published' } });

			const enabled = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 105 });
			expect(enabled.statusCode).toBe(200);
			expect(enabled.body.version).toBe(106);
			expect(enabled.body.agent).toMatchObject({
				_id: 'agent-1',
				seatId: 'seat-1',
				headVersion: 106,
				status: 'published',
				readiness: 'published, waiting for engine',
				readinessReason: 'waiting-for-engine',
			});
			expect(models.AiAgents.setHeadVersionById).toHaveBeenCalledWith('agent-1', 105, { version: 106, status: 'published' });

			const insertedRev = models.AiAgentRevisions.insertOne.mock.calls[0][0];
			const parsed = parseStoredRecord110(insertedRev.bytes);
			expect(parsed).toMatchObject({
				id: 'seat-1',
				version: 106,
				status: 'published',
				instructions: 'Original instructions.',
				chat: { claim: CLAIM, rooms: ['room-general'] },
			});
			expect(insertedRev.action).toBe('enable');
			expect(models.ServerEvents.createAuditServerEvent).toHaveBeenCalledWith(
				'ai-agent.changed',
				expect.objectContaining({ action: 'agent.enable', agentId: 'agent-1', version: 106 }),
				expect.objectContaining({ type: 'user', _id: 'admin-1' }),
			);
		});

		it('never leaves a published head on a retired seat or joins rooms when seats.retire races Turn on', async () => {
			// Simulate shared mutable state between ai-agents.seats.retire and ai-agents.enable.
			const initialRevision = buildAgentRecord110({
				id: 'seat-1',
				version: 105,
				updatedAt: new Date().toISOString(),
				name: 'Docs Helper',
				instructions: 'Original instructions.',
				model: { provider: 'openrouter', id: 'openai/gpt-4o-mini' },
				tools: ['docs_search'],
				skills: { commit: SKILLS_COMMIT, ids: ['public-docs'] },
				status: 'disabled',
				chat: { claim: CLAIM, rooms: ['room-general'] },
			});
			const storedSeat: IAiSeat = seatDoc('seat-1', {
				state: 'claimed',
				agentId: 'agent-1',
				allowedRoomIds: ['room-general'],
				allowedToolIds: ['docs_search'],
				claimedAt: new Date(),
			});
			const storedAgent = {
				_id: 'agent-1',
				engineId: 'eng-1',
				seatId: 'seat-1',
				claim: CLAIM,
				lastVersion: 105,
				headVersion: 105,
				status: 'disabled' as 'published' | 'disabled',
				createdAt: new Date(),
			};
			const storedRevisions = new Map<number, { agentId: string; version: number; bytes: typeof initialRevision.binary; digest: string }>([
				[105, { agentId: 'agent-1', version: 105, bytes: initialRevision.binary, digest: initialRevision.digest }],
			]);

			models.AiSeats.findOneBySeatId.mockImplementation(async () => ({ ...storedSeat }));
			models.AiSeats.retireSeat.mockImplementation(async () => {
				if (storedSeat.state === 'retired') {
					return { modifiedCount: 0 };
				}
				storedSeat.state = 'retired';
				return { modifiedCount: 1 };
			});
			models.AiAgents.findOneById.mockImplementation(async () => ({ ...storedAgent }));
			models.AiAgents.findOneBySeatId.mockImplementation(async () => ({ ...storedAgent }));
			const allocateNext = async () => {
				storedAgent.lastVersion += 1;
				return storedAgent.lastVersion;
			};
			const swapHead = async (_id: string, expected: number | undefined, next: { version: number; status: 'published' | 'disabled' }) => {
				if (storedAgent.headVersion !== expected) {
					return { modifiedCount: 0 };
				}
				storedAgent.headVersion = next.version;
				storedAgent.status = next.status;
				return { modifiedCount: 1 };
			};
			models.AiAgents.allocateVersionById.mockImplementation(allocateNext);
			models.AiAgentRevisions.insertOne.mockImplementation(async (rev: any) => {
				storedRevisions.set(rev.version, rev);
				return { insertedId: `rev-${rev.version}` };
			});
			models.AiAgentRevisions.findOneByAgentIdAndVersion.mockImplementation(
				async (_id: string, v: number) => storedRevisions.get(v) ?? null,
			);
			models.AiAgents.setHeadVersionById.mockImplementation(swapHead);
			models.AiEngines.findOneById.mockResolvedValue(
				engine120(
					[{ seatId: 'seat-1', allowedTools: ['docs_search'] }],
					[observedSeat('seat-1', { state: 'claimed', allowedRooms: ['room-general'], acceptedVersion: 105, reason: 'record-disabled' })],
				),
			);
			models.Users.findOneById.mockResolvedValue({
				_id: 'bot-seat-1',
				username: 'bot-seat-1',
				type: 'bot',
				roles: ['bot'],
				active: true,
				aiAgents: { engineId: 'eng-1', activatedAt: new Date() },
			});

			// Interleaving: enable passes initial checks, then retire runs and wins the head swap before enable swaps.
			let retireRes1: { statusCode: number; body: any } | undefined;
			models.AiAgents.allocateVersionById.mockImplementation(async () => {
				if (!retireRes1) {
					retireRes1 = await callRoute('ai-agents.seats.retire', { seatId: 'seat-1' });
				}
				return allocateNext();
			});

			const enableRes = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 105 });
			expect(retireRes1?.statusCode).toBe(200);
			expect(enableRes).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-head-conflict' } });
			expect(storedSeat.state).toBe('retired');
			expect(storedAgent.status).toBe('disabled');
			expect(storedAgent.headVersion).toBe(106);
			expect(models.Users.activateReservedAgentBot).not.toHaveBeenCalled();
			expect(addUsersToRoomMethod).not.toHaveBeenCalled();

			// Reverse interleaving: retire marks seat retired, enable wins head swap 106->107 before retire swaps;
			// enable re-checks seat and leaves zero join/activation, while retire retries head swap 107->108 (disabled).
			storedSeat.state = 'claimed';
			storedAgent.headVersion = 106;
			storedAgent.lastVersion = 106;
			storedAgent.status = 'disabled';
			const rev106 = buildAgentRecord110({
				id: 'seat-1',
				version: 106,
				updatedAt: new Date().toISOString(),
				name: 'Docs Helper',
				instructions: 'Original instructions.',
				model: { provider: 'openrouter', id: 'openai/gpt-4o-mini' },
				tools: ['docs_search'],
				skills: { commit: SKILLS_COMMIT, ids: ['public-docs'] },
				status: 'disabled',
				chat: { claim: CLAIM, rooms: ['room-general'] },
			});
			storedRevisions.set(106, { agentId: 'agent-1', version: 106, bytes: rev106.binary, digest: rev106.digest });
			models.AiAgents.allocateVersionById.mockImplementation(allocateNext);
			let racingEnableRes: { statusCode: number; body: any } | undefined;
			models.AiAgents.setHeadVersionById.mockImplementation(
				async (id: string, expected: number | undefined, next: { version: number; status: 'published' | 'disabled' }) => {
					if (!racingEnableRes && next.status === 'disabled' && expected === 106) {
						// Enable wins the 106 -> published swap right before retire's first CAS attempt;
						// seat is already retired so enable aborts before activation/join and retire retries on 107.
						racingEnableRes = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 106 });
					}
					return swapHead(id, expected, next);
				},
			);
			// Allow enable to pass its initial seat read before retire marks it retired (simulating concurrent start).
			let seatReadsDuringRace = 0;
			models.AiSeats.findOneBySeatId.mockImplementation(async () => {
				seatReadsDuringRace += 1;
				// 1st read is retireSeatById's initial seat check; 2nd read is racing enable's pre-check (still claimed);
				// 3rd read is racing enable's post-swap seat re-check (now retired).
				if (seatReadsDuringRace === 2) {
					return { ...storedSeat, state: 'claimed' as const };
				}
				return { ...storedSeat };
			});

			const retireRes2 = await callRoute('ai-agents.seats.retire', { seatId: 'seat-1' });
			expect(retireRes2.statusCode).toBe(200);
			expect(racingEnableRes).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-seat-not-claimed' } });
			expect(storedSeat.state).toBe('retired');
			expect(storedAgent.status).toBe('disabled');
			expect(storedAgent.headVersion).toBeGreaterThan(106);
			expect(models.Users.activateReservedAgentBot).not.toHaveBeenCalled();
			expect(addUsersToRoomMethod).not.toHaveBeenCalled();
		});

		it('refuses turning on an already-published agent or when caller lacks room invite permission for an unjoined room', async () => {
			setupExistingAgent({ status: 'published', allowedRooms: ['room-general'] });
			const alreadyOn = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 100 });
			expect(alreadyOn).toMatchObject({ statusCode: 400, body: { errorType: 'error-ai-agent-not-disabled' } });

			setupExistingAgent({ status: 'disabled', allowedRooms: ['room-general'] });
			models.Subscriptions.findOneByRoomIdAndUserId.mockResolvedValueOnce(null);
			jest.mocked(assertCanAddUsersToRoom).mockRejectedValueOnce(new Error('not-allowed'));
			const denied = await callRoute('ai-agents.enable', { agentId: 'agent-1', expectedVersion: 100 });
			expect(denied.statusCode).toBe(403);
			expect(models.AiAgentRevisions.insertOne).not.toHaveBeenCalled();
		});

		it('computes capacity from one server function across ready, full, engine-unconfirmed, stale, and unregistered cases', () => {
			const nowMs = Date.now();
			const freshEngine = engine120(
				[
					{ seatId: 'seat-1', allowedTools: ['docs_search'] },
					{ seatId: 'seat-2', allowedTools: ['docs_search'] },
					{ seatId: 'seat-3', allowedTools: ['docs_search'] },
				],
				[
					observedSeat('seat-1', { state: 'claimed' }),
					observedSeat('seat-2', { state: 'claimed' }),
					observedSeat('seat-3', { state: 'provisioned' }),
				],
			);

			// 2 claimed + 1 confirmed registered: all 3 key-bearing seats are in use, 1 ready for a new agent.
			const withFree = computeEngineCapacity(
				freshEngine,
				[
					seatDoc('seat-1', { state: 'claimed', agentId: 'agent-1' }),
					seatDoc('seat-2', { state: 'claimed', agentId: 'agent-2' }),
					seatDoc('seat-3', { state: 'registered' }),
				],
				new Map([
					['seat-1', { _id: 'agent-1' }],
					['seat-2', { _id: 'agent-2' }],
				]),
				nowMs,
			);
			expect(withFree).toEqual({ inUse: 3, total: 3, readyForNewAgent: 1, canCreate: true });

			// 2 claimed (including turned off) + 1 retired: 3 of 3 in use, 0 ready, blocked by no-places-free.
			const full = computeEngineCapacity(
				freshEngine,
				[
					seatDoc('seat-1', { state: 'claimed', agentId: 'agent-1' }),
					seatDoc('seat-2', { state: 'claimed', agentId: 'agent-2' }),
					seatDoc('seat-3', { state: 'retired' }),
				],
				new Map([
					['seat-1', { _id: 'agent-1' }],
					['seat-2', { _id: 'agent-2' }],
				]),
				nowMs,
			);
			expect(full).toEqual({ inUse: 3, total: 3, readyForNewAgent: 0, canCreate: false, createBlockedReason: 'no-places-free' });

			// 1 registered seat that engine disagrees with (or has not confirmed): 1 of 3 in use, 0 ready, engine-unconfirmed.
			const unconfirmed = computeEngineCapacity(
				engine120([{ seatId: 'seat-1', allowedTools: ['docs_search'] }], [observedSeat('seat-1', { state: 'claimed' })]),
				[seatDoc('seat-1', { state: 'registered' })],
				new Map(),
				nowMs,
			);
			expect(unconfirmed).toEqual({
				inUse: 1,
				total: 3,
				readyForNewAgent: 0,
				canCreate: false,
				createBlockedReason: 'engine-unconfirmed',
			});

			// Stale engine report: 0 ready, engine-report-stale.
			const stale = computeEngineCapacity(
				engine120([{ seatId: 'seat-1', allowedTools: ['docs_search'] }], [observedSeat('seat-1')], new Date(nowMs - 121_000)),
				[seatDoc('seat-1', { state: 'registered' })],
				new Map(),
				nowMs,
			);
			expect(stale).toEqual({
				inUse: 1,
				total: 3,
				readyForNewAgent: 0,
				canCreate: false,
				createBlockedReason: 'engine-report-stale',
			});

			// Unregistered engine-only seat in seatTools still counts in inUse, blocked by no-seats-registered.
			const noSeats = computeEngineCapacity(
				engine120([{ seatId: 'seat-only-on-engine', allowedTools: ['docs_search'] }], []),
				[],
				new Map(),
				nowMs,
			);
			expect(noSeats).toEqual({
				inUse: 1,
				total: 3,
				readyForNewAgent: 0,
				canCreate: false,
				createBlockedReason: 'no-seats-registered',
			});
		});
	});
});

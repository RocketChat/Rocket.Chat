import { ClientSafeError } from '@rocket.chat/core-services';
import { FederationValidationError, federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { FederationMatrix } from './FederationMatrix';
import { createOrUpdateFederatedUser } from './helpers/createOrUpdateFederatedUser';

jest.mock('@rocket.chat/federation-sdk', () => {
	class FederationValidationError extends Error {
		constructor(
			public code: string,
			public userMessage: string,
			public details: { userId?: string; domain?: string } = {},
		) {
			super(userMessage);
		}
	}
	const schema = { parse: (value: string) => value };

	return {
		FederationValidationError,
		FederationRequestError: class extends Error {},
		userIdSchema: schema,
		roomIdSchema: schema,
		eventIdSchema: schema,
		federationSDK: {
			createDirectMessage: jest.fn(),
			eventEmitterService: { on: jest.fn() },
		},
	};
});

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockImplementation(() => ({
		error: jest.fn(),
		warn: jest.fn(),
		info: jest.fn(),
		debug: jest.fn(),
	})),
}));

jest.mock('./allowList', () => ({
	findDisallowedDomains: jest.fn().mockResolvedValue([]),
}));

jest.mock('./helpers/createOrUpdateFederatedUser', () => ({
	createOrUpdateFederatedUser: jest.fn(),
}));

const createDirectMessage = federationSDK.createDirectMessage as jest.MockedFunction<typeof federationSDK.createDirectMessage>;
const mockCreateOrUpdateFederatedUser = createOrUpdateFederatedUser as jest.MockedFunction<typeof createOrUpdateFederatedUser>;

const findOneById = jest.fn();
const findOneByUsername = jest.fn();

const makeService = () => {
	const service = new FederationMatrix();
	(service as unknown as { serverName: string }).serverName = 'local.org';
	return service;
};

const rejection = async (promise: Promise<unknown>) => {
	try {
		await promise;
	} catch (error) {
		return error as ClientSafeError;
	}
	throw new Error('expected a rejection');
};

describe('FederationMatrix.createDirectMessageRoom', () => {
	beforeAll(() => {
		mockModel('Users', { findOneById, findOneByUsername });
	});

	beforeEach(() => {
		jest.clearAllMocks();
		findOneById.mockResolvedValue({ username: 'bob' });
		findOneByUsername.mockResolvedValue(null);
		createDirectMessage.mockResolvedValue('!dm:local.org' as Awaited<ReturnType<typeof federationSDK.createDirectMessage>>);
	});

	it('creates the Matrix room for every member but the creator, in Matrix ids', async () => {
		const result = await makeService().createDirectMessageRoom(['bob', 'alice', '@zed:remote.org'], 'u1');

		expect(createDirectMessage).toHaveBeenCalledWith({
			creatorUserId: '@bob:local.org',
			members: ['@alice:local.org', '@zed:remote.org'],
		});
		expect(result).toEqual({ mrid: '!dm:local.org', origin: 'local.org' });
	});

	it('creates the local record of a remote member only once the Matrix room exists', async () => {
		await makeService().createDirectMessageRoom(['bob', '@zed:remote.org'], 'u1');

		expect(mockCreateOrUpdateFederatedUser).toHaveBeenCalledWith(expect.objectContaining({ username: '@zed:remote.org' }));
		expect(createDirectMessage.mock.invocationCallOrder[0]).toBeLessThan(mockCreateOrUpdateFederatedUser.mock.invocationCallOrder[0]);
	});

	it('reports a remote user that does not exist as error-federation-user-not-found and creates no local record', async () => {
		createDirectMessage.mockRejectedValue(
			new FederationValidationError('USER_NOT_FOUND', 'not found', { userId: '@zedd:remote.org' as never, domain: 'remote.org' }),
		);

		const error = await rejection(makeService().createDirectMessageRoom(['bob', '@zedd:remote.org'], 'u1'));

		expect(error).toBeInstanceOf(ClientSafeError);
		expect(error.error).toBe('error-federation-user-not-found');
		expect(error.reason).toContain('@zedd:remote.org');
		expect(mockCreateOrUpdateFederatedUser).not.toHaveBeenCalled();
	});

	it('reports an unreachable server as error-federation-connection-failed', async () => {
		createDirectMessage.mockRejectedValue(
			new FederationValidationError('CONNECTION_FAILED', 'unreachable', { domain: 'invalid-domain.xyz' }),
		);

		const error = await rejection(makeService().createDirectMessageRoom(['bob', '@user:invalid-domain.xyz'], 'u1'));

		expect(error.error).toBe('error-federation-connection-failed');
		expect(error.reason).toContain('invalid-domain.xyz');
		expect(mockCreateOrUpdateFederatedUser).not.toHaveBeenCalled();
	});

	it('passes on any other failure unchanged', async () => {
		const failure = new Error('boom');
		createDirectMessage.mockRejectedValue(failure);

		await expect(makeService().createDirectMessageRoom(['bob', '@zed:remote.org'], 'u1')).rejects.toBe(failure);
	});
});

import { ConnectionLoginTokens } from './ConnectionLoginTokens';

const userId = 'user-id';

const deferred = () => {
	let resolve!: () => void;
	const promise = new Promise<void>((r) => {
		resolve = r;
	});
	return { promise, resolve };
};

const settle = async () => {
	for (let i = 0; i < 3; i++) {
		await new Promise((resolve) => setImmediate(resolve));
	}
};

describe('ConnectionLoginTokens', () => {
	const onError = jest.fn();
	const watchLoginToken = jest.fn();
	let watches: Set<{ hashedToken: string; onRemoved: () => void }>;
	let tokens: ConnectionLoginTokens;

	const watch = (hashedToken: string, onRemoved: () => void) => {
		const entry = { hashedToken, onRemoved };
		watches.add(entry);
		return { stop: () => void watches.delete(entry) };
	};

	const removeTokens = (...kept: string[]) =>
		[...watches].filter(({ hashedToken }) => !kept.includes(hashedToken)).forEach(({ onRemoved }) => onRemoved());

	const registered = () => {
		const connection = { id: 'connection-id', close: jest.fn() };
		tokens.register(connection);
		return connection;
	};

	beforeEach(() => {
		watches = new Set();
		onError.mockReset();
		watchLoginToken.mockReset();
		watchLoginToken.mockImplementation(async (_userId, hashedToken, onRemoved) => watch(hashedToken, onRemoved));
		tokens = new ConnectionLoginTokens(watchLoginToken);
	});

	it('ignores a token set on a connection that was never registered', async () => {
		tokens.set(userId, { id: 'unregistered', close: jest.fn() }, 'hashed', onError);
		await settle();

		expect(tokens.get('unregistered')).toBeUndefined();
		expect(watchLoginToken).not.toHaveBeenCalled();
	});

	it('closes the connection when its token is removed', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();
		removeTokens('other');

		expect(tokens.get(connection.id)).toBe('hashed');
		expect(watchLoginToken).toHaveBeenCalledTimes(1);
		expect(watchLoginToken).toHaveBeenCalledWith(userId, 'hashed', expect.any(Function));
		expect(connection.close).toHaveBeenCalledTimes(1);
	});

	it('arms the watcher after the token is set, not before', () => {
		tokens.set(userId, registered(), 'hashed', onError);

		expect(watchLoginToken).not.toHaveBeenCalled();
	});

	it('closes the connection at once when the token is already gone when armed', async () => {
		watchLoginToken.mockImplementation(async (_userId, _hashedToken, onRemoved) => {
			onRemoved();
			return { stop: () => undefined };
		});
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();

		expect(connection.close).toHaveBeenCalledTimes(1);
	});

	it('stops the old watcher when a newer token is set', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'old', onError);
		await settle();
		tokens.set(userId, connection, 'new', onError);
		await settle();
		removeTokens('new');

		expect(tokens.get(connection.id)).toBe('new');
		expect(connection.close).not.toHaveBeenCalled();
	});

	it('stops the watcher and forgets the token when the token is cleared', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();
		tokens.set(userId, connection, null, onError);
		await settle();

		expect(tokens.get(connection.id)).toBeUndefined();
		expect(watchLoginToken).toHaveBeenCalledTimes(1);
		expect(watches.size).toBe(0);
	});

	it('keeps only the newest of two sets racing to arm', async () => {
		const lookup = deferred();
		watchLoginToken.mockImplementationOnce(async (_userId, hashedToken, onRemoved) => {
			await lookup.promise;
			return watch(hashedToken, onRemoved);
		});
		const connection = registered();

		tokens.set(userId, connection, 'old', onError);
		await settle();
		tokens.set(userId, connection, 'new', onError);
		await settle();
		lookup.resolve();
		await settle();

		expect([...watches].map(({ hashedToken }) => hashedToken)).toEqual(['new']);

		removeTokens();

		expect(connection.close).toHaveBeenCalledTimes(1);
	});

	it('does not close the connection for a token found gone after a newer set', async () => {
		const lookup = deferred();
		watchLoginToken.mockImplementationOnce(async (_userId, _hashedToken, onRemoved) => {
			await lookup.promise;
			onRemoved();
			return { stop: () => undefined };
		});
		const connection = registered();

		tokens.set(userId, connection, 'old', onError);
		await settle();
		tokens.set(userId, connection, null, onError);
		lookup.resolve();
		await settle();

		expect(connection.close).not.toHaveBeenCalled();
	});

	it('arms the watcher when the token is seeded between the set and the arm', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		tokens.seed(connection, 'hashed');
		await settle();
		removeTokens();

		expect(connection.close).toHaveBeenCalledTimes(1);
	});

	it('seeds the token of an unregistered connection, clearing it on an anonymous call', () => {
		const connection = { id: 'seeded' };

		tokens.seed(connection, 'hashed');
		expect(tokens.get('seeded')).toBe('hashed');

		tokens.seed(connection);
		expect(tokens.get('seeded')).toBeUndefined();
	});

	it('stops the watcher and forgets the connection when released', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();
		tokens.release(connection.id);
		tokens.set(userId, connection, 'again', onError);
		await settle();

		expect(tokens.get(connection.id)).toBeUndefined();
		expect(watchLoginToken).toHaveBeenCalledTimes(1);
		expect(watches.size).toBe(0);
	});

	it('cancels a pending arm when released', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		tokens.release(connection.id);
		await settle();

		expect(watchLoginToken).not.toHaveBeenCalled();
	});

	it('stops only the watcher, keeping the token, when asked to', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();
		tokens.stopWatcher(connection.id);

		expect(tokens.get(connection.id)).toBe('hashed');
		expect(watches.size).toBe(0);
	});

	it('cancels a pending arm when the watcher is stopped before it runs', async () => {
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		tokens.stopWatcher(connection.id);
		await settle();

		expect(watchLoginToken).not.toHaveBeenCalled();
		expect(tokens.get(connection.id)).toBe('hashed');
	});

	it('cancels a pending arm when the watcher is stopped during its lookup', async () => {
		const lookup = deferred();
		watchLoginToken.mockImplementationOnce(async (_userId, hashedToken, onRemoved) => {
			await lookup.promise;
			return watch(hashedToken, onRemoved);
		});
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();
		tokens.stopWatcher(connection.id);
		lookup.resolve();
		await settle();

		expect(watchLoginToken).toHaveBeenCalledTimes(1);
		expect(watches.size).toBe(0);
	});

	it('hands a failed arm to onError', async () => {
		const error = new Error('db down');
		watchLoginToken.mockRejectedValue(error);
		const connection = registered();

		tokens.set(userId, connection, 'hashed', onError);
		await settle();

		expect(onError).toHaveBeenCalledTimes(1);
		expect(onError).toHaveBeenCalledWith('Exception in defer callback', error);
		expect(connection.close).not.toHaveBeenCalled();
	});
});

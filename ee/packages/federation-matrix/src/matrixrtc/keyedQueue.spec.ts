import { createKeyedQueue } from './keyedQueue.js';

const deferred = () => {
	let resolve: () => void = () => undefined;
	let reject: (err: Error) => void = () => undefined;
	const promise = new Promise<void>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const settle = () => new Promise(process.nextTick);

describe('createKeyedQueue', () => {
	it('runs the tasks of one key one after another, in the order they were queued', async () => {
		const queue = createKeyedQueue();
		const first = deferred();
		const order: string[] = [];

		const a = queue('room', async () => {
			order.push('a:start');
			await first.promise;
			order.push('a:end');
		});
		const b = queue('room', async () => {
			order.push('b');
		});
		await settle();

		expect(order).toEqual(['a:start']);

		first.resolve();
		await Promise.all([a, b]);

		expect(order).toEqual(['a:start', 'a:end', 'b']);
	});

	it('goes on with the next task when one fails, and gives the failure to its caller', async () => {
		const queue = createKeyedQueue();

		const failing = queue('room', () => Promise.reject(new Error('boom')));
		const next = queue('room', () => Promise.resolve('next'));

		await expect(failing).rejects.toThrow('boom');
		await expect(next).resolves.toBe('next');
	});

	it('runs the tasks of different keys at the same time', async () => {
		const queue = createKeyedQueue();
		const blocked = deferred();
		const ran: string[] = [];

		const a = queue('room1', async () => {
			await blocked.promise;
			ran.push('room1');
		});
		await queue('room2', async () => {
			ran.push('room2');
		});

		expect(ran).toEqual(['room2']);

		blocked.resolve();
		await a;
	});

	it('forgets a key once its queue drains, and starts it afresh', async () => {
		const queue = createKeyedQueue();
		const ran: number[] = [];

		await queue('room', async () => {
			ran.push(1);
		});
		await settle();
		await queue('room', async () => {
			ran.push(2);
		});

		expect(ran).toEqual([1, 2]);
	});
});

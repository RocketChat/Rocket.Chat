import { MatrixLocalKeysError } from './MatrixLocalKeys.js';
import { MatrixStream } from './MatrixStream.js';

beforeEach(() => {
	jest.useFakeTimers();
});

afterEach(() => {
	jest.useRealTimers();
});

it('coalesces wakes during an outstanding request without dropping the trailing hint', async () => {
	let finish!: (value: 'idle') => void;
	const first = new Promise<'idle'>((resolve) => {
		finish = resolve;
	});
	const drain = jest.fn(async (): Promise<'idle'> => 'idle').mockReturnValueOnce(first);
	const stream = new MatrixStream(drain);
	stream.wake();
	await jest.advanceTimersByTimeAsync(200);
	for (let i = 0; i < 100; i++) stream.wake();
	await jest.advanceTimersByTimeAsync(5000);
	expect(drain).toHaveBeenCalledTimes(1);
	finish('idle');
	await jest.advanceTimersByTimeAsync(300);
	expect(drain).toHaveBeenCalledTimes(2);
	await jest.advanceTimersByTimeAsync(90_000);
	expect(drain).toHaveBeenCalledTimes(2);
	await jest.advanceTimersByTimeAsync(61_000);
	expect(drain).toHaveBeenCalledTimes(3);
	stream.close();
	await jest.advanceTimersByTimeAsync(200_000);
	expect(drain).toHaveBeenCalledTimes(3);
});

it('does not retry a missing device on a timer', async () => {
	const drain = jest.fn(async (): Promise<'idle'> => 'idle').mockRejectedValueOnce(new MatrixLocalKeysError());
	const stream = new MatrixStream(drain);
	stream.wake();
	await jest.advanceTimersByTimeAsync(180_000);
	expect(drain).toHaveBeenCalledTimes(1);
	stream.reconnect();
	await jest.advanceTimersByTimeAsync(200);
	expect(drain).toHaveBeenCalledTimes(2);
	stream.close();
});

it('backs off after failures, but reconnect resumes immediately', async () => {
	const drain = jest
		.fn(async (): Promise<'idle'> => 'idle')
		.mockRejectedValueOnce(new Error('offline'))
		.mockRejectedValueOnce(new Error('offline'));
	const stream = new MatrixStream(drain);
	stream.wake();
	await jest.advanceTimersByTimeAsync(1200);
	expect(drain).toHaveBeenCalledTimes(2);
	stream.wake();
	await jest.advanceTimersByTimeAsync(1500);
	expect(drain).toHaveBeenCalledTimes(2);
	stream.reconnect();
	await jest.advanceTimersByTimeAsync(200);
	expect(drain).toHaveBeenCalledTimes(3);
	stream.close();
});

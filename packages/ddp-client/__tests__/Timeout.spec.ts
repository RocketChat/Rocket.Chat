import { TimeoutControl } from '../src/TimeoutControl';

jest.useFakeTimers();
jest.spyOn(global, 'setTimeout');

it('should call the heartbeat and timeout callbacks respecting the informed time', async function () {
	const heartbeatCallback = jest.fn();
	const timeoutCallback = jest.fn();

	const timeout = new TimeoutControl(100);
	timeout.reset();

	expect(setTimeout).toHaveBeenCalledTimes(2);

	timeout.on('heartbeat', heartbeatCallback);
	timeout.on('timeout', timeoutCallback);

	// At this point in time, the callback should not have been called yet
	expect(heartbeatCallback).not.toHaveBeenCalled();
	expect(timeoutCallback).not.toHaveBeenCalled();

	jest.advanceTimersByTime(60);

	expect(heartbeatCallback).toHaveBeenCalledTimes(1);
	expect(timeoutCallback).not.toHaveBeenCalled();

	jest.advanceTimersByTime(60);

	expect(heartbeatCallback).toHaveBeenCalledTimes(1);
	expect(timeoutCallback).toHaveBeenCalledTimes(1);
});

it('should never call the timeout callback if the reset method is called', async function () {
	const heartbeatCallback = jest.fn();
	const timeoutCallback = jest.fn();

	const timeout = new TimeoutControl(100);
	timeout.reset();

	expect(setTimeout).toHaveBeenCalledTimes(2);

	timeout.on('heartbeat', heartbeatCallback);
	timeout.on('timeout', timeoutCallback);

	// At this point in time, the callback should not have been called yet
	expect(heartbeatCallback).not.toHaveBeenCalled();
	expect(timeoutCallback).not.toHaveBeenCalled();

	jest.advanceTimersByTime(60);

	expect(heartbeatCallback).toHaveBeenCalledTimes(1);
	expect(timeoutCallback).not.toHaveBeenCalled();

	timeout.reset();

	jest.advanceTimersByTime(60);

	expect(heartbeatCallback).toHaveBeenCalledTimes(2);
	expect(timeoutCallback).not.toHaveBeenCalled();
});

it('should not reset timeout on incoming ping messages', () => {
	let messageHandler: ((message: { msg: string }) => void) | undefined;
	const closeMock = jest.fn();
	const pingMock = jest.fn();

	const mockDdp = {
		ping: pingMock,
		onMessage: (cb: (message: { msg: string }) => void) => {
			messageHandler = cb;
			return () => undefined;
		},
	} as unknown as Parameters<typeof TimeoutControl.create>[0];

	const mockConnection = {
		ws: { close: closeMock },
		on: jest.fn(),
	} as unknown as Parameters<typeof TimeoutControl.create>[1];

	const timeout = TimeoutControl.create(mockDdp, mockConnection, 100, 50);
	timeout.reset();

	// Incoming ping from server should not reset the timeout
	jest.advanceTimersByTime(40);
	messageHandler?.({ msg: 'ping' });

	jest.advanceTimersByTime(60);
	expect(pingMock).toHaveBeenCalledTimes(1);
	expect(closeMock).toHaveBeenCalledTimes(1);
});

afterEach(() => {
	jest.clearAllMocks();
});

import { after, describe, it } from 'node:test';

import { expect } from 'expect';
import type { Context } from 'hono';
import { fn } from 'jest-mock';

import { remoteAddressMiddleware } from './remoteAddressMiddleware';

describe('remoteAddressMiddleware', () => {
	const originalEnv = process.env.HTTP_FORWARDED_COUNT;
	after(() => {
		if (originalEnv === undefined) delete process.env.HTTP_FORWARDED_COUNT;
		else process.env.HTTP_FORWARDED_COUNT = originalEnv;
	});
	it('should set remoteAddress from x-real-ip header', async () => {
		const mockContext = {
			env: {
				server: {
					incoming: {
						headers: { 'x-real-ip': '192.168.1.1' },
						socket: {
							remoteAddress: '10.0.0.1',
						},
					},
				},
			},
			set: fn(),
		} as unknown as Context;

		const next = fn(async () => undefined);

		await remoteAddressMiddleware(mockContext, next);

		expect(mockContext.set).toHaveBeenCalledWith('remoteAddress', '192.168.1.1');
		expect(next).toHaveBeenCalled();
	});

	it('should set remoteAddress from socket.remoteAddress when no headers are present', async () => {
		const mockContext = {
			env: {
				server: {
					incoming: {
						headers: {},
						socket: {
							remoteAddress: '10.0.0.1',
						},
					},
				},
			},
			set: fn(),
		} as unknown as Context;

		const next = fn(async () => undefined);

		await remoteAddressMiddleware(mockContext, next);

		expect(mockContext.set).toHaveBeenCalledWith('remoteAddress', '10.0.0.1');
		expect(next).toHaveBeenCalled();
	});

	it('should handle x-forwarded-for header with HTTP_FORWARDED_COUNT', async () => {
		process.env.HTTP_FORWARDED_COUNT = '2';
		const mockContext = {
			env: {
				server: {
					incoming: {
						headers: { 'x-forwarded-for': '192.168.1.1, 10.0.0.1, 172.16.0.1' },
						socket: {
							remoteAddress: '10.0.0.1',
						},
					},
				},
			},
			set: fn(),
		} as unknown as Context;

		const next = fn(async () => undefined);

		await remoteAddressMiddleware(mockContext, next);

		expect(mockContext.set).toHaveBeenCalledWith('remoteAddress', '10.0.0.1');
		expect(next).toHaveBeenCalled();
	});

	it('should fallback to socket.remoteAddress when x-forwarded-for count is invalid', async () => {
		process.env.HTTP_FORWARDED_COUNT = '5';
		const mockContext = {
			env: {
				server: {
					incoming: {
						headers: { 'x-forwarded-for': '192.168.1.1, 10.0.0.1' },
						socket: {
							remoteAddress: '10.0.0.1',
						},
					},
				},
			},
			set: fn(),
		} as unknown as Context;

		const next = fn(async () => undefined);

		await remoteAddressMiddleware(mockContext, next);

		expect(mockContext.set).toHaveBeenCalledWith('remoteAddress', '10.0.0.1');
		expect(next).toHaveBeenCalled();
	});

	it('should handle missing socket information', async () => {
		const mockContext = {
			env: {
				server: {
					incoming: {
						headers: { 'x-forwarded-for': '192.168.1.1' },
						socket: {},
						connection: {},
					},
				},
			},
			set: fn(),
		} as unknown as Context;

		const next = fn(async () => undefined);

		await remoteAddressMiddleware(mockContext, next);

		expect(mockContext.set).toHaveBeenCalledWith('remoteAddress', '192.168.1.1');
		expect(next).toHaveBeenCalled();
	});
});

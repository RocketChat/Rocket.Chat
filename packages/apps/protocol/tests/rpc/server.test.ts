import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { z } from 'zod';

import { notification as notificationMessage, request as requestMessage } from '../../src/framing/jsonrpc';
import { notification, request, type } from '../../src/rpc/contract';
import type { Handlers, Middleware } from '../../src/rpc/server';
import { InputError, UnknownProcedureError, implement, use } from '../../src/rpc/server';

type Ctx = { appId: string; calls: string[] };

const contract = {
	room: {
		getById: request({
			input: z.strictObject({ roomId: z.string() }),
			output: type<{ id: string; appId: string } | undefined>(),
		}),
		archive: request({ input: z.strictObject({ roomId: z.string() }), output: type<void>() }),
		fail: request({ input: z.strictObject({}), output: type<void>() }),
	},
	runtime: {
		log: notification({ input: z.strictObject({ entries: z.array(z.string()) }) }),
	},
};

const record =
	(name: string): Middleware<Ctx> =>
	({ ctx, next }) => {
		ctx.calls.push(name);

		return next();
	};

const roomHandlers: Handlers<(typeof contract)['room'], Ctx> = {
	getById: ({ ctx, input }) => {
		ctx.calls.push('handler');

		return { id: input.roomId, appId: ctx.appId };
	},
	archive: use(record('procedure'), ({ ctx }) => {
		ctx.calls.push('handler');
	}),
	fail: ({ ctx }) => {
		ctx.calls.push('handler');

		throw new Error('the bridge threw');
	},
};

const runtimeHandlers: Handlers<(typeof contract)['runtime'], Ctx> = {
	log: ({ ctx, input }) => {
		ctx.calls.push(...input.entries);
	},
};

const implementation = implement(contract, { room: roomHandlers, runtime: runtimeHandlers }, { use: [record('implement')] });

const newContext = (): Ctx => ({ appId: 'app1', calls: [] });

describe('implement', () => {
	it('throws on a procedure without a handler', () => {
		assert.throws(() => implement(contract, { room: roomHandlers } as never), /No handler for runtime\.log/);
	});

	it('throws on a contract key that contains a dot', () => {
		const dotted = { 'room.v2': { archive: contract.room.archive } };

		assert.throws(() => implement(dotted, { 'room.v2': { archive: () => undefined } }), TypeError);
	});
});

describe('call', () => {
	it('passes the context and the parsed input to the handler', async () => {
		assert.deepStrictEqual(await implementation.call('room.getById', { roomId: 'r1' }, newContext()), { id: 'r1', appId: 'app1' });
	});

	it('throws UnknownProcedureError on a path the contract does not declare', async () => {
		await assert.rejects(implementation.call('room.delete', {}, newContext()), UnknownProcedureError);
	});

	it('throws InputError on a params object that fails the schema', async () => {
		await assert.rejects(implementation.call('room.getById', { roomId: 42 }, newContext()), InputError);
	});

	it('throws InputError on a key that the input does not declare', async () => {
		await assert.rejects(implementation.call('room.getById', { roomId: 'r1', appId: 'other' }, newContext()), InputError);
	});

	it('does not run the middleware when the input fails the schema', async () => {
		const ctx = newContext();

		await assert.rejects(implementation.call('room.archive', {}, ctx));

		assert.deepStrictEqual(ctx.calls, []);
	});
});

describe('middleware', () => {
	it('runs the implement level, the procedure level, then the handler', async () => {
		const ctx = newContext();

		await implementation.call('room.archive', { roomId: 'r1' }, ctx);

		assert.deepStrictEqual(ctx.calls, ['implement', 'procedure', 'handler']);
	});

	it('skips the handler when it returns without a call to next', async () => {
		const skip: Middleware<Ctx> = () => 'skipped';
		const skipping = implement<typeof contract, Ctx>(contract, {
			room: { ...roomHandlers, getById: use(skip, roomHandlers.getById) },
			runtime: runtimeHandlers,
		});
		const ctx = newContext();

		assert.strictEqual(await skipping.call('room.getById', { roomId: 'r1' }, ctx), 'skipped');
		assert.deepStrictEqual(ctx.calls, []);
	});

	it('gets the path, the procedure and the parsed input', async () => {
		let seen: unknown;
		const spy: Middleware<Ctx> = ({ path, procedure, input, next }) => {
			seen = { path, procedure, input };

			return next();
		};

		await implement(contract, { room: roomHandlers, runtime: runtimeHandlers }, { use: [spy] }).call(
			'room.getById',
			{ roomId: 'r1' },
			newContext(),
		);

		assert.deepStrictEqual(seen, { path: 'room.getById', procedure: contract.room.getById, input: { roomId: 'r1' } });
	});
});

describe('dispatch', () => {
	const dispatchRequest = (method: string, params: object) => implementation.dispatch(requestMessage('k1', method, params), newContext());

	it('answers a request with the handler value', async () => {
		assert.deepStrictEqual(await dispatchRequest('room.getById', { roomId: 'r1' }), {
			jsonrpc: '2.0',
			id: 'k1',
			result: { id: 'r1', appId: 'app1' },
		});
	});

	it('answers null for a handler that returns nothing', async () => {
		assert.deepStrictEqual(await dispatchRequest('room.archive', { roomId: 'r1' }), { jsonrpc: '2.0', id: 'k1', result: null });
	});

	it('answers -32601 with the path for an unknown path', async () => {
		const response = await dispatchRequest('bridges:getRoomBridge:doGetById', ['r1']);

		assert.strictEqual(response?.error?.code, -32601);
		assert.deepStrictEqual(response?.error?.data, { detail: 'bridges:getRoomBridge:doGetById' });
	});

	for (const method of ['__proto__', 'constructor', 'room.constructor', 'room.getById.extra', 'toString', '']) {
		it(`answers -32601 and runs no handler for the method ${JSON.stringify(method)}`, async () => {
			const ctx = newContext();
			const response = await implementation.dispatch(requestMessage('k1', method, { roomId: 'r1' }), ctx);

			assert.strictEqual(response?.error?.code, -32601);
			assert.deepStrictEqual(ctx.calls, []);
		});
	}

	it('answers -32600 for a request to a notification procedure', async () => {
		const ctx = newContext();
		const response = await implementation.dispatch(requestMessage('k1', 'runtime.log', { entries: [] }), ctx);

		assert.strictEqual(response?.error?.code, -32600);
		assert.deepStrictEqual(ctx.calls, []);
	});

	describe('-32602', () => {
		const detailOf = async (method: string, params: unknown) => {
			const ctx = newContext();
			const response = await implementation.dispatch(requestMessage('k1', method, params as object), ctx);

			assert.strictEqual(response?.error?.code, -32602);
			assert.deepStrictEqual(ctx.calls, []);

			const { detail } = response?.error?.data as { detail: unknown };

			assert.ok(Array.isArray(detail));
			assert.ok(
				detail.every((entry) => typeof entry === 'string'),
				'the detail holds no Zod issue object',
			);

			return detail as string[];
		};

		it('names the field of a wrong type', async () => {
			const detail = await detailOf('room.getById', { roomId: 42 });

			assert.strictEqual(detail.length, 1);
			assert.match(detail[0], /^roomId: /);
		});

		it('names an unknown field', async () => {
			assert.deepStrictEqual(await detailOf('room.getById', { roomId: 'r1', appId: 'other' }), ['appId: Unrecognized key']);
		});

		it('names the field that is missing', async () => {
			assert.match((await detailOf('room.getById', {}))[0], /^roomId: /);
		});

		it('answers for positional params', async () => {
			assert.match((await detailOf('room.getById', ['m1']))[0], /^params: /);
		});

		it('answers for absent params', async () => {
			assert.match((await detailOf('room.getById', undefined))[0], /^params: /);
		});

		it('answers for null params', async () => {
			assert.match((await detailOf('room.getById', null))[0], /^params: /);
		});
	});

	it('runs the handler of a procedure with no fields on {}', async () => {
		const ctx = newContext();
		const response = await implementation.dispatch(requestMessage('k1', 'room.fail', {}), ctx);

		assert.strictEqual(response?.error?.code, -32000);
		assert.ok(ctx.calls.includes('handler'));
	});

	it('answers -32000 with the message, the name and the stack of an error that the handler throws', async () => {
		const response = await dispatchRequest('room.fail', {});
		const data = response?.error?.data as { name?: string; stack?: string };

		assert.strictEqual(response?.error?.code, -32000);
		assert.strictEqual(response?.error?.message, 'the bridge threw');
		assert.strictEqual(data.name, 'Error');
		assert.match(data.stack ?? '', /the bridge threw/);
	});

	describe('a handler that throws a value of its own', () => {
		const dispatchThrowing = (thrown: unknown) =>
			implement<typeof contract, Ctx>(contract, {
				room: {
					...roomHandlers,
					fail: () => {
						throw thrown;
					},
				},
				runtime: runtimeHandlers,
			}).dispatch(requestMessage('k1', 'room.fail', {}), newContext());

		it('keeps -32070 and answers { name } for a string data', async () => {
			const response = await dispatchThrowing(Object.assign(new Error('not allowed'), { code: -32070, data: 'a string' }));

			assert.deepStrictEqual({ ...response?.error }, { message: 'not allowed', code: -32070, data: { name: 'Error' } });
		});

		it('keeps -32070 and answers a plain object for an Error as data', async () => {
			const response = await dispatchThrowing(Object.assign(new Error('not allowed'), { code: -32070, data: new TypeError('inner') }));
			const data = response?.error?.data;

			assert.strictEqual(response?.error?.code, -32070);
			assert.strictEqual(data instanceof Error, false);
			assert.deepStrictEqual(data, { name: 'Error' });
		});

		it('answers the name of the exception for -32070', async () => {
			class UserNotAllowedException extends Error {
				public readonly code = -32070;

				public override readonly name = 'UserNotAllowedException';
			}

			const response = await dispatchThrowing(new UserNotAllowedException('no'));

			assert.deepStrictEqual(response?.error?.data, { name: 'UserNotAllowedException' });
		});

		it('names the exception when the thrown value carries no text name', async () => {
			const response = await dispatchThrowing({ code: -32070, name: 7, message: 'no' });

			assert.deepStrictEqual({ ...response?.error }, { message: 'no', code: -32070, data: { name: 'AppsEngineException' } });
		});

		it('answers -32000 with the text of a string and no stack', async () => {
			const response = await dispatchThrowing('boom');

			assert.deepStrictEqual({ ...response?.error }, { message: 'boom', code: -32000, data: {} });
		});

		it('answers -32000 for null without a throw of its own', async () => {
			const response = await dispatchThrowing(null);

			assert.strictEqual(response?.error?.code, -32000);
			assert.strictEqual(response?.error?.message, 'null');
			assert.strictEqual((response?.error?.data as { stack?: string }).stack, undefined);
		});

		it('answers -32000 for an object without a prototype', async () => {
			const response = await dispatchThrowing(Object.create(null));

			assert.strictEqual(response?.error?.code, -32000);
		});

		it('answers -32000 for a thrown value whose code getter throws', async () => {
			const response = await dispatchThrowing({
				get code(): number {
					throw new Error('getter');
				},
				message: 'odd',
			});

			assert.strictEqual(response?.error?.code, -32000);
			assert.strictEqual(response?.error?.message, 'odd');
		});
	});

	it('runs a notification and answers nothing', async () => {
		const ctx = newContext();

		assert.strictEqual(await implementation.dispatch(notificationMessage('runtime.log', { entries: ['a', 'b'] }), ctx), undefined);
		assert.deepStrictEqual(ctx.calls, ['implement', 'a', 'b']);
	});

	it('rejects a notification that fails', async () => {
		await assert.rejects(implementation.dispatch(notificationMessage('runtime.log', { entries: 'a' }), newContext()), InputError);
	});

	it('rejects a notification to a request procedure', async () => {
		const ctx = newContext();

		await assert.rejects(implementation.dispatch(notificationMessage('room.archive', { roomId: 'r1' }), ctx), /Wrong message kind/);
		assert.deepStrictEqual(ctx.calls, []);
	});
});

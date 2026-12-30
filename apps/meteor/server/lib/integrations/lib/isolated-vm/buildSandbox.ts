import { EventEmitter } from 'node:events';

import { serverFetch as fetch, Response } from '@rocket.chat/server-fetch';
import ivm, { type Context } from 'isolated-vm';

import * as s from '../../../../../lib/utils/stringUtils';

const proxyObject = (obj: Record<string, any>, forbiddenKeys: string[] = []): Record<string, any> => {
	return copyObject({
		isProxy: true,
		get: (key: string) => {
			if (forbiddenKeys.includes(key)) {
				return undefined;
			}

			const value = obj[key];

			if (typeof value === 'function') {
				// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- proxies calls to arbitrary host functions
				return makeHostFunction(async (...args) => obj[key](...args));
			}

			return makeTransferable(value);
		},
	});
};

const copyObject = (obj: Record<string, any> | any[]): Record<string, any> | any[] => {
	if (Array.isArray(obj)) {
		// oxlint-disable-next-line typescript/no-unsafe-return -- the elements of the object being copied are untyped by design
		return obj.map((data) => copyData(data));
	}

	if (obj instanceof Response) {
		return proxyObject(obj, ['clone']);
	}

	if (isSemiTransferable(obj)) {
		return obj;
	}

	if (typeof obj[Symbol.iterator as any] === 'function') {
		return copyObject(Array.from(obj as any));
	}

	if (obj instanceof EventEmitter) {
		return {};
	}

	const keys = Object.keys(obj);

	return {
		...Object.fromEntries(
			keys.map((key) => {
				const data = obj[key];

				if (typeof data === 'function') {
					// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- proxies calls to arbitrary host functions whose results are untyped
					return [key, new ivm.Callback((...args: any[]) => obj[key](...args))];
				}

				return [key, copyData(data)];
			}),
		),
	};
};

// Transferable data can be passed to isolates directly
const isTransferable = (data: any): data is ivm.Transferable => {
	const dataType = typeof data;

	if (data === ivm) {
		return true;
	}

	if (['null', 'undefined', 'string', 'number', 'boolean', 'function'].includes(dataType)) {
		return true;
	}

	if (dataType !== 'object') {
		return false;
	}

	return (
		data instanceof ivm.Isolate ||
		data instanceof ivm.Context ||
		data instanceof ivm.Script ||
		data instanceof ivm.ExternalCopy ||
		data instanceof ivm.Callback ||
		data instanceof ivm.Reference
	);
};

// Semi-transferable data can be copied with an ivm.ExternalCopy without needing any manipulation.
const isSemiTransferable = (data: any) => data instanceof ArrayBuffer;

const copyData = <T extends ivm.Transferable | Record<string, any> | any[]>(data: T): T | Record<string, any> | any[] =>
	isTransferable(data) ? data : copyObject(data);
const makeTransferable = (data: any) => (isTransferable(data) ? data : new ivm.ExternalCopy(copyObject(data)).copyInto());

// isolated-vm aborts the process when a host promise settles with more than the isolate can hold, so it settles with a handle.
const makeHostFunction = (fn: (...args: any[]) => Promise<any>) =>
	new ivm.Reference(async (...args: any[]) => {
		try {
			return makeTransferable({ value: new ivm.ExternalCopy(copyData(await fn(...args))) });
		} catch (err) {
			const { name, message, stack } = Object(err);
			return makeTransferable({ error: new ivm.ExternalCopy({ name, message, stack }) });
		}
	});

export const buildSandbox = (context: Context) => {
	const { global: jail } = context;
	jail.setSync('global', jail.derefInto());
	jail.setSync('ivm', ivm);

	jail.setSync('s', makeTransferable(s));
	jail.setSync('console', makeTransferable(console));

	jail.setSync(
		'serverFetch',
		makeHostFunction((url: string, options?: any, allowSelfSignedCerts?: boolean) =>
			// SECURITY: Integrations can only be configured by users with enough privileges. It's ok to disable this check here.
			fetch(url, { ...(options ?? {}), ignoreSsrfValidation: true }, allowSelfSignedCerts),
		),
	);
};

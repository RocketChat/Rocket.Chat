import { MastraLogger } from '@mastra/core/logger';
import { Logger } from '@rocket.chat/logger';

type ErrorLike = { name?: unknown; message: string; stack?: unknown };

// A serialized error arrives as a plain object, which carries the same request data as the error it came from
const isErrorLike = (value: object): value is ErrorLike =>
	value instanceof Error ||
	('message' in value &&
		typeof value.message === 'string' &&
		(('stack' in value && typeof value.stack === 'string') || ('name' in value && typeof value.name === 'string')));

const sanitize = (value: unknown, ancestors = new Set<object>()): unknown => {
	if (typeof value !== 'object' || value === null || value instanceof Date) {
		return value;
	}

	if (isErrorLike(value)) {
		return { name: value.name, message: value.message, stack: value.stack };
	}

	if (ancestors.has(value)) {
		return '[Circular]';
	}

	ancestors.add(value);

	const sanitized = Array.isArray(value)
		? value.map((item) => sanitize(item, ancestors))
		: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitize(item, ancestors)]));

	ancestors.delete(value);

	return sanitized;
};

const toEntry = (msg: string, args: unknown[]) => ({ msg, ...(args.length && { args: args.map((arg) => sanitize(arg)) }) });

/** Sends Mastra's logs to the service logger, keeping only the name, message and stack of an error. */
export class RocketChatMastraLogger extends MastraLogger {
	private readonly output = new Logger('Mastra');

	debug(message: string, ...args: unknown[]): void {
		this.output.debug(toEntry(message, args));
	}

	info(message: string, ...args: unknown[]): void {
		this.output.info(toEntry(message, args));
	}

	warn(message: string, ...args: unknown[]): void {
		this.output.warn(toEntry(message, args));
	}

	error(message: string, ...args: unknown[]): void {
		this.output.error(toEntry(message, args));
	}
}

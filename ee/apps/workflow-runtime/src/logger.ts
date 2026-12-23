import { MastraLogger } from '@mastra/core/logger';
import { Logger } from '@rocket.chat/logger';

type ErrorLike = { name?: unknown; message: string; stack?: unknown };

// A serialized error arrives as a plain object, which carries the same request data as the error it came from
const isErrorLike = (value: object): value is ErrorLike =>
	value instanceof Error ||
	('message' in value &&
		typeof value.message === 'string' &&
		(('stack' in value && typeof value.stack === 'string') ||
			('name' in value && typeof value.name === 'string') ||
			// A serialized `MastraError` can have neither
			('domain' in value && 'category' in value)));

const parseSerializedError = (text: string): ErrorLike | undefined => {
	if (!text.startsWith('{')) {
		return;
	}

	try {
		const value: object = JSON.parse(text);

		return isErrorLike(value) ? value : undefined;
	} catch {
		return undefined;
	}
};

export type Redact = (text: string) => string;

/** Creates a function that removes every occurrence of a secret from a text. */
export const createRedact = (secrets: string[]): Redact => {
	// A shorter secret can be part of a longer one, which must be removed as a whole
	const longestFirst = [...secrets].sort((a, b) => b.length - a.length);

	return (text) => longestFirst.reduce((redacted, secret) => redacted.replaceAll(secret, '[REDACTED]'), text);
};

const sanitize = (value: unknown, redact: Redact, ancestors = new Set<object>()): unknown => {
	if (typeof value === 'string') {
		const error = parseSerializedError(value);

		return error ? sanitize(error, redact, ancestors) : redact(value);
	}

	if (typeof value !== 'object' || value === null || value instanceof Date) {
		return value;
	}

	if (isErrorLike(value)) {
		return Object.fromEntries(
			Object.entries({ name: value.name, message: value.message, stack: value.stack }).map(([key, item]) => [
				key,
				sanitize(item, redact, ancestors),
			]),
		);
	}

	if (ancestors.has(value)) {
		return '[Circular]';
	}

	ancestors.add(value);

	const sanitized = Array.isArray(value)
		? value.map((item) => sanitize(item, redact, ancestors))
		: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitize(item, redact, ancestors)]));

	ancestors.delete(value);

	return sanitized;
};

/** Sends Mastra's logs to the service logger, without secrets and with only the name, message and stack of an error. */
export class RocketChatMastraLogger extends MastraLogger {
	private readonly output = new Logger('Mastra');

	constructor(private readonly redact: Redact) {
		super();
	}

	private toEntry(message: string, args: unknown[]) {
		return { msg: this.redact(message), ...(args.length && { args: args.map((arg) => sanitize(arg, this.redact)) }) };
	}

	debug(message: string, ...args: unknown[]): void {
		this.output.debug(this.toEntry(message, args));
	}

	info(message: string, ...args: unknown[]): void {
		this.output.info(this.toEntry(message, args));
	}

	warn(message: string, ...args: unknown[]): void {
		this.output.warn(this.toEntry(message, args));
	}

	error(message: string, ...args: unknown[]): void {
		this.output.error(this.toEntry(message, args));
	}
}

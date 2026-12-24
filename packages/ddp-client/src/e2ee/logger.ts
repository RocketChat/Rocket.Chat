export type E2ESpan = {
	set(key: string, value: unknown): E2ESpan;
	info(message: string): void;
	warn(message: string): void;
	error(message: string, error?: unknown): void;
};

export type E2ELogger = { span(label: string): E2ESpan };

const silentSpan: E2ESpan = {
	set: () => silentSpan,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
};

export const createSilentLogger = (): E2ELogger => ({ span: () => silentSpan });

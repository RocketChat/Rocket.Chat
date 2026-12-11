const statuses = new WeakMap<object, number>();

/** Keeps the HTTP status an error body arrived with, for the callers that are handed the body alone. */
export const rememberErrorStatus = (body: unknown, status: number): void => {
	if (typeof body === 'object' && body !== null) {
		statuses.set(body, status);
	}
};

export const errorStatusOf = (error: unknown): number | undefined =>
	typeof error === 'object' && error !== null ? statuses.get(error) : undefined;

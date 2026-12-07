/** Loads a test subject against the current mocks without leaving it cached for the next suite. */
export function requireFresh<T>(from: NodeJS.Require, subject: string, ...dependencies: string[]): T {
	const entries = [subject, ...dependencies].map((name) => {
		const id = from.resolve(name);
		return [id, from.cache[id]] as const;
	});
	try {
		for (const [id] of entries) {
			delete from.cache[id];
		}
		return from(subject) as T;
	} finally {
		for (const [id, previous] of entries) {
			if (previous) {
				from.cache[id] = previous;
			} else {
				delete from.cache[id];
			}
		}
	}
}

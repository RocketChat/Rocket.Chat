import { Users } from '@rocket.chat/models';

type Watch = { hashedToken: string; onRemoved: () => void };

const watchesByUser = new Map<string, Set<Watch>>();

/**
 * Calls `onRemoved` once the user no longer holds the login token, at once when that is already the case.
 */
export const watchLoginToken = async (
	userId: string | null | undefined,
	hashedToken: string,
	onRemoved: () => void,
): Promise<{ stop(): void }> => {
	const user = userId && (await Users.findOneByIdAndLoginHashedToken(userId, hashedToken, { projection: { _id: 1 } }));
	if (!userId || !user) {
		onRemoved();
		return { stop: () => undefined };
	}

	const watch = { hashedToken, onRemoved };
	const watches = watchesByUser.get(userId) ?? new Set();
	watchesByUser.set(userId, watches.add(watch));
	return { stop: () => void watches.delete(watch) };
};

/**
 * Tells the watchers of a user's login tokens which tokens a change to the user removed.
 */
export const processLoginTokenChange = (diff: Record<string, unknown>, userId: string): void => {
	const watches = watchesByUser.get(userId);
	if (!watches || !('services.resume.loginTokens' in diff)) {
		return;
	}
	const loginTokens = diff['services.resume.loginTokens'] as { hashedToken: string }[] | undefined;
	const tokens = loginTokens?.map(({ hashedToken }) => hashedToken);

	for (const watch of watches) {
		if (!tokens?.includes(watch.hashedToken)) {
			watches.delete(watch);
			watch.onRemoved();
		}
	}
};

import type { E2EESearchRoomState } from '@rocket.chat/desktop-api';
import type { E2EESearchRoomBackfill, E2EESearchRoomCoverage } from '@rocket.chat/ui-contexts';

/**
 * Reads the coverage from the backfill cursor. A message is never sent after its last update, so the index holds every
 * message sent since the cursor time.
 */
export const toRoomCoverage = (state: E2EESearchRoomState | undefined, backfill: E2EESearchRoomBackfill): E2EESearchRoomCoverage => {
	if (state?.backfillDone) return state.limitedSince === undefined ? { done: true } : { done: true, limitedSince: state.limitedSince };
	const since = state?.backfillCursor === undefined ? Number.NaN : Number.parseInt(`${state.backfillCursor}`, 10);
	return Number.isFinite(since) ? { done: false, since, backfill } : { done: false, backfill };
};

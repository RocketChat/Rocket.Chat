import type { IMessage } from '@rocket.chat/core-typings';
import { useEffect, useMemo, useState } from 'react';

import { MAX_MATRIX_HISTORY_IDS } from '../../../../../lib/matrixHistory';
import { readMatrixHistoryAbsences } from '../../../../lib/e2ee/matrix/MatrixClient';
import { missingKey } from '../lib/groupMatrixHistory';

type HistoryScope = { rid: string; roomId?: string; uid?: string; ignored?: string[] };

/** Evidence belongs only to the viewer and original events in this open room, never to the shared message store. */
export const useMatrixHistoryAbsences = (source: IMessage[], { rid, roomId, uid, ignored }: HistoryScope) => {
	const scope = useMemo(() => {
		if (roomId && uid) return { rid, roomId, uid, checked: new Set<string>(), active: true };
	}, [rid, roomId, uid]);
	const [result, setResult] = useState<{ scope: typeof scope; away: Set<string> }>();

	useEffect(() => {
		if (!scope) return;
		scope.active = true;
		return () => {
			scope.active = false;
		};
	}, [scope]);

	useEffect(() => {
		if (!scope) return;
		const candidates: { mid: string; eventId: string }[] = [];
		for (const message of source) {
			const eventId = message.federation?.eventId;
			if (!eventId || message.rid !== scope.rid || scope.checked.has(eventId)) continue;
			if (missingKey(message, ignored)) candidates.push({ mid: message._id, eventId });
		}
		if (!candidates.length) return;

		const load = async () => {
			for (const { eventId } of candidates) scope.checked.add(eventId);
			for (let offset = 0; offset < candidates.length && scope.active; offset += MAX_MATRIX_HISTORY_IDS) {
				const batch = candidates.slice(offset, offset + MAX_MATRIX_HISTORY_IDS);
				const evidence = await readMatrixHistoryAbsences(
					scope.rid,
					batch.map(({ mid }) => mid),
				).catch(() => undefined);
				if (!scope.active) return;
				if (!evidence || scope.uid !== evidence.uid || scope.roomId !== evidence.roomId) {
					// Approval or reconnection can make the next page update eligible for evidence.
					for (let index = offset; index < candidates.length; index++) scope.checked.delete(candidates[index].eventId);
					return;
				}
				if (!evidence.events.length) continue;
				const requested = new Set(batch.map(({ eventId }) => eventId));
				const confirmed = evidence.events.filter((id) => requested.has(id));
				if (!confirmed.length) continue;
				setResult((previous) => {
					const away = new Set(previous?.scope === scope ? previous.away : undefined);
					for (const id of confirmed) away.add(id);
					return { scope, away };
				});
			}
		};
		// Coalesce key failures as a page decrypts. A failed lookup must leave the existing key guidance intact.
		const timeout = setTimeout(() => void load(), 100);
		return () => clearTimeout(timeout);
	}, [source, scope, ignored]);

	return result?.scope === scope ? result?.away : undefined;
};

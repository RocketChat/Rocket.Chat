import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useRef, useState } from 'react';

// While `draftPending` is true the draft of the room is still being fetched: nothing is saved over it, and it is returned as `lateDraft` when it arrives.
export const useDraft = (rid: string, serverDraft?: string, tmid?: string, threadExists = true, draftPending = false) => {
	const storageKey = `messagebox_${rid}${tmid ? `-${tmid}` : ''}`;
	const saveDraft = useEndpoint('POST', '/v1/rooms.saveDraft');

	const pendingKey = `${storageKey}_pending`;

	const setLocalDraft = useCallback(
		(value?: string) => {
			if (value) {
				localStorage.setItem(storageKey, value);
			} else {
				localStorage.removeItem(storageKey);
				localStorage.removeItem(pendingKey);
			}
		},
		[storageKey, pendingKey],
	);

	const draftRef = useRef<string | null>(null);
	// Text typed while the server draft was pending is newer than the server draft that is still stale on a later visit.
	// It is flushed on leave, so the marker does not outlive it.
	const [initialValue] = useState(() => {
		const local = localStorage.getItem(storageKey);
		if (local && localStorage.getItem(pendingKey)) {
			draftRef.current = local;
			return local;
		}
		return serverDraft || local || '';
	});
	const [lateDraft, setLateDraft] = useState<string>();
	const threadExistsRef = useRef(threadExists);
	const serverValueRef = useRef(serverDraft ?? '');

	const draftPendingRef = useRef(draftPending);
	const waitedForDraftRef = useRef(draftPending);

	useEffect(() => {
		threadExistsRef.current = threadExists;
	}, [threadExists]);

	useEffect(() => {
		draftPendingRef.current = draftPending;
		if (draftPending) {
			waitedForDraftRef.current = true;
			return;
		}
		if (!waitedForDraftRef.current) {
			return;
		}

		waitedForDraftRef.current = false;
		if (!serverDraft) {
			return;
		}

		serverValueRef.current = serverDraft;
		setLateDraft(serverDraft);
	}, [draftPending, serverDraft]);

	const persistLocal = useCallback(
		(value: string) => {
			draftRef.current = value;
			setLocalDraft(value);
			if (value && draftPendingRef.current) {
				localStorage.setItem(pendingKey, '1');
			} else {
				localStorage.removeItem(pendingKey);
			}
		},
		[setLocalDraft, pendingKey],
	);

	const flushDraft = useCallback(
		(value?: string) => {
			const draft = value ?? draftRef.current;

			if (draft === null) {
				return;
			}

			if (draftPendingRef.current) {
				// An empty value while pending is not a choice to clear the draft that has not arrived.
				draftRef.current = draft || null;
				return;
			}

			draftRef.current = null;

			if (tmid && !threadExistsRef.current && draft) {
				return;
			}

			if (draft === serverValueRef.current) {
				setLocalDraft();
				return;
			}

			const previousServerValue = serverValueRef.current;
			serverValueRef.current = draft;

			void saveDraft({ rid, draft, ...(tmid && { tmid }) })
				.then(() => {
					if (draftRef.current === null) {
						setLocalDraft();
					}
				})
				.catch((error) => {
					if (serverValueRef.current === draft) {
						serverValueRef.current = previousServerValue;
					}

					console.warn(error);
				});
		},
		[saveDraft, rid, tmid, setLocalDraft],
	);

	const discardDraft = useCallback(() => flushDraft(''), [flushDraft]);

	return {
		initialValue,
		lateDraft,
		persistLocal,
		flushDraft,
		discardDraft,
	};
};

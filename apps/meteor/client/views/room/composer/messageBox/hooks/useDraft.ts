import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useRef, useState } from 'react';

import { composerDraftStorage } from '../../../../../lib/composerDraftStorage';

// While the room draft is loading, defer saves and only offer the arriving draft if there is no newer local text.
export const useDraft = (rid: string, serverDraft?: string, tmid?: string, threadExists = true, draftPending = false) => {
	const storageKey = `messagebox_${rid}${tmid ? `-${tmid}` : ''}`;
	const saveDraft = useEndpoint('POST', '/v1/rooms.saveDraft');

	const setLocalDraft = useCallback((value?: string) => composerDraftStorage.write(storageKey, value), [storageKey]);

	// Text typed while the server draft was pending is newer than the server draft that is still stale on a later visit.
	// It is flushed on leave, so the marker does not outlive it.
	const [{ initialValue, pendingLocal }] = useState(() => {
		const { text: local, pending } = composerDraftStorage.read(storageKey);
		if (local && pending) {
			return { initialValue: local, pendingLocal: true };
		}
		return { initialValue: serverDraft || local || '', pendingLocal: false };
	});
	const draftRef = useRef<string | null>(pendingLocal ? initialValue : null);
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
		// useApplyLateDraft checks the live composer text. The debounced draftRef can still contain deleted text.
		setLateDraft(pendingLocal ? undefined : serverDraft);
	}, [draftPending, serverDraft, pendingLocal]);

	const persistLocal = useCallback(
		(value: string) => {
			draftRef.current = value;
			setLocalDraft(value);
			composerDraftStorage.markPending(storageKey, !!value && draftPendingRef.current);
		},
		[setLocalDraft, storageKey],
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

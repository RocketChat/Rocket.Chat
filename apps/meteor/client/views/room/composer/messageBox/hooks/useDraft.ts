import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { composerDraftStorage } from '../../../../../lib/composerDraftStorage';

// With `memoryOnly` the text never leaves this composer. It may end once the room turns out not to need it.
// While `serverDraftPending` is true the draft of the room is still being fetched: nothing is saved over it, and it is returned as `lateDraft` when it arrives.
export const useDraft = (
	rid: string,
	serverDraft?: string,
	tmid?: string,
	threadExists = true,
	serverDraftPending = false,
	memoryOnly = false,
) => {
	const draftPending = serverDraftPending || memoryOnly;
	const storageKey = `messagebox_${rid}${tmid ? `-${tmid}` : ''}`;
	const saveDraft = useEndpoint('POST', '/v1/rooms.saveDraft');

	const setLocalDraft = useCallback((value?: string) => composerDraftStorage.write(storageKey, value), [storageKey]);

	const draftRef = useRef<string | null>(null);
	// Text typed while the server draft was pending is newer than the server draft that is still stale on a later visit.
	// It is flushed on leave, so the marker does not outlive it.
	const [initialValue] = useState(() => {
		if (memoryOnly) return '';
		const { text: local, pending } = composerDraftStorage.read(storageKey);
		if (local && pending) {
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
	// The composer already shows what was saved, so an empty text is a choice to clear it.
	const shownRef = useRef(!draftPending);
	const heldInMemoryRef = useRef(memoryOnly);
	// The composer keeps the first callbacks it receives, so they read the current rule instead of closing over it.
	const memoryOnlyRef = useRef(memoryOnly);

	useLayoutEffect(() => {
		memoryOnlyRef.current = memoryOnly;
	}, [memoryOnly]);

	useEffect(() => {
		threadExistsRef.current = threadExists;
	}, [threadExists]);

	useEffect(() => {
		draftPendingRef.current = draftPending;
		if (draftPending) {
			waitedForDraftRef.current = true;
			heldInMemoryRef.current ||= memoryOnly;
			return;
		}
		if (!waitedForDraftRef.current) {
			return;
		}

		waitedForDraftRef.current = false;
		const alreadyShown = heldInMemoryRef.current && shownRef.current;
		shownRef.current = true;
		const local = heldInMemoryRef.current ? composerDraftStorage.read(storageKey) : undefined;
		heldInMemoryRef.current = false;
		const draft = local?.text && local.pending ? local.text : serverDraft || local?.text;
		if (!draft || alreadyShown) {
			return;
		}

		serverValueRef.current = serverDraft ?? '';
		setLateDraft(draft);
	}, [draftPending, memoryOnly, serverDraft, storageKey]);

	const persistLocal = useCallback(
		(value: string) => {
			const cleared = !value && shownRef.current;
			draftRef.current = value || cleared || !draftPendingRef.current ? value : null;
			if (memoryOnlyRef.current) {
				if (cleared) setLocalDraft();
				return;
			}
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

			if (memoryOnlyRef.current || draftPendingRef.current) {
				// An empty value while pending is not a choice to clear the draft that has not arrived.
				draftRef.current = draft || shownRef.current ? draft : null;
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

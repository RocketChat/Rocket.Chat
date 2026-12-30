import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useDraft } from './useDraft';

const storageKey = (rid: string, tmid?: string) => `messagebox_${rid}${tmid ? `-${tmid}` : ''}`;

const seedLocalDraft = (value: string, rid: string, tmid?: string) => {
	localStorage.setItem(storageKey(rid, tmid), value);
};

const readLocalDraft = (rid: string, tmid?: string) => localStorage.getItem(storageKey(rid, tmid));

type RenderUseDraftProps = {
	serverDraft?: string;
	threadExists?: boolean;
	draftPending?: boolean;
};

const renderUseDraft = ({
	rid = 'rid',
	serverDraft,
	tmid,
	threadExists,
	draftPending,
	endpointHandler = jest.fn(() => null),
}: {
	rid?: string;
	tmid?: string;
	endpointHandler?: jest.Mock;
} & RenderUseDraftProps = {}) => {
	const { result, rerender, unmount } = renderHook<ReturnType<typeof useDraft>, RenderUseDraftProps>(
		({ serverDraft, threadExists, draftPending }) => useDraft(rid, serverDraft, tmid, threadExists, draftPending),
		{
			initialProps: { serverDraft, threadExists, draftPending },
			wrapper: mockAppRoot().withEndpoint('POST', '/v1/rooms.saveDraft', endpointHandler).build(),
		},
	);

	return { result, rerender, unmount, endpointHandler };
};

afterEach(() => {
	localStorage.clear();
	jest.restoreAllMocks();
});

describe('initialValue', () => {
	it('should be an empty string when there is no server draft nor local draft', () => {
		const { result } = renderUseDraft();

		expect(result.current.initialValue).toBe('');
	});

	it('should restore the local draft when there is no server draft', () => {
		seedLocalDraft('local draft', 'rid');

		const { result } = renderUseDraft();

		expect(result.current.initialValue).toBe('local draft');
	});

	it('should restore the server draft when provided', () => {
		const { result } = renderUseDraft({ serverDraft: 'server draft' });

		expect(result.current.initialValue).toBe('server draft');
	});

	it('should prefer the server draft over the local draft', () => {
		seedLocalDraft('local draft', 'rid');

		const { result } = renderUseDraft({ serverDraft: 'server draft' });

		expect(result.current.initialValue).toBe('server draft');
	});

	it('should fall back to the local draft when the server draft is an empty string', () => {
		seedLocalDraft('local draft', 'rid');

		const { result } = renderUseDraft({ serverDraft: '' });

		expect(result.current.initialValue).toBe('local draft');
	});

	it('should restore the thread-scoped local draft when a tmid is provided', () => {
		seedLocalDraft('room draft', 'rid');
		seedLocalDraft('thread draft', 'rid', 'tmid');

		const { result } = renderUseDraft({ tmid: 'tmid' });

		expect(result.current.initialValue).toBe('thread draft');
	});

	it('should not restore the room draft in a thread composer', () => {
		seedLocalDraft('room draft', 'rid');

		const { result } = renderUseDraft({ tmid: 'tmid' });

		expect(result.current.initialValue).toBe('');
	});

	it('should remain stable across rerenders even if the server draft changes', () => {
		const { result, rerender } = renderUseDraft({ serverDraft: 'first' });

		rerender({ serverDraft: 'second' });

		expect(result.current.initialValue).toBe('first');
	});
});

describe('persistLocal', () => {
	it('should write the draft to local storage under the room-scoped key', () => {
		const { result } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
		});

		expect(readLocalDraft('rid')).toBe('typed message');
	});

	it('should write the draft to local storage under the thread-scoped key when a tmid is provided', () => {
		const { result } = renderUseDraft({ tmid: 'tmid' });

		act(() => {
			result.current.persistLocal('typed in thread');
		});

		expect(readLocalDraft('rid', 'tmid')).toBe('typed in thread');
		expect(readLocalDraft('rid')).toBe(null);
	});

	it('should overwrite a previously persisted draft', () => {
		const { result } = renderUseDraft();

		act(() => {
			result.current.persistLocal('first');
			result.current.persistLocal('second');
		});

		expect(readLocalDraft('rid')).toBe('second');
	});

	it('should remove the local entry instead of storing an empty string', () => {
		seedLocalDraft('local draft', 'rid');

		const { result } = renderUseDraft();

		act(() => {
			result.current.persistLocal('');
		});

		expect(readLocalDraft('rid')).toBe(null);
	});

	it('should not call the save draft endpoint', () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});
});

describe('flushDraft', () => {
	it('should not call the save draft endpoint when no draft was persisted', () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should not flush a draft restored from local storage that was never re-persisted', () => {
		seedLocalDraft('restored draft', 'rid');

		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should save the persisted draft to the server', async () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed message' });
	});

	it('should remove the local copy once the draft is saved to the server', async () => {
		const { result } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
		});

		await waitFor(() => expect(readLocalDraft('rid')).toBe(null));
	});

	it('never persists an encrypted thread draft to the server or clear local storage on unmount', () => {
		const save = jest.fn();
		const wrapper = mockAppRoot().withEndpoint('POST', '/v1/rooms.saveDraft', save).build();
		const { result, rerender, unmount } = renderHook(
			({ pending }) => useDraft('rid', pending ? undefined : 'late draft', 'root', true, pending, true),
			{ initialProps: { pending: true }, wrapper },
		);
		act(() => {
			result.current.persistLocal('private thread draft');
		});
		rerender({ pending: false });
		expect(result.current.lateDraft).toBeUndefined();
		act(() => {
			result.current.flushDraft('private thread draft');
		});
		unmount();
		expect(save).not.toHaveBeenCalled();
		expect(readLocalDraft('rid', 'root')).toBeNull();
	});

	it('should restore and save the draft once the room turns out not to need secrecy', async () => {
		seedLocalDraft('local draft', 'rid');
		const save = jest.fn(() => null);
		const wrapper = mockAppRoot().withEndpoint('POST', '/v1/rooms.saveDraft', save).build();
		const { result, rerender } = renderHook(({ secret }) => useDraft('rid', undefined, undefined, true, false, secret), {
			initialProps: { secret: true },
			wrapper,
		});
		expect(result.current.initialValue).toBe('');
		act(() => result.current.persistLocal('typed while checking'));
		expect(readLocalDraft('rid')).toBe('local draft');
		rerender({ secret: false });
		expect(result.current.lateDraft).toBe('local draft');
		act(() => result.current.flushDraft());
		await waitFor(() => expect(save).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed while checking' }));
	});

	it('should apply the current rule through the callbacks the composer received first', async () => {
		const save = jest.fn(() => null);
		const wrapper = mockAppRoot().withEndpoint('POST', '/v1/rooms.saveDraft', save).build();
		const { result, rerender } = renderHook(({ secret }) => useDraft('rid', undefined, undefined, true, false, secret), {
			initialProps: { secret: false },
			wrapper,
		});
		const { persistLocal, flushDraft } = result.current;
		rerender({ secret: true });
		act(() => persistLocal('kept in memory'));
		act(() => flushDraft());
		expect(readLocalDraft('rid')).toBeNull();
		expect(save).not.toHaveBeenCalled();
		rerender({ secret: false });
		act(() => persistLocal('saved again'));
		expect(readLocalDraft('rid')).toBe('saved again');
	});

	it('should include the tmid when flushing a thread draft', async () => {
		const { result, endpointHandler } = renderUseDraft({ tmid: 'tmid' });

		act(() => {
			result.current.persistLocal('typed in thread');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed in thread', tmid: 'tmid' });
	});

	it('should flush only the latest persisted draft', async () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('first');
			result.current.persistLocal('second');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'second' });
	});

	it('should flush an empty draft to clear an existing server draft', async () => {
		const { result, endpointHandler } = renderUseDraft({ serverDraft: 'server draft' });

		act(() => {
			result.current.persistLocal('');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: '' });
	});

	it('should not call the endpoint when flushing an empty draft with no existing server draft', () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('');
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should not re-save a restored server draft that was not edited', () => {
		const { result, endpointHandler } = renderUseDraft({ serverDraft: 'server draft' });

		act(() => {
			result.current.persistLocal('server draft');
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should not flush the same draft twice', async () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
	});

	it('should flush again after a new draft is persisted', async () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('first');
			result.current.flushDraft();
			result.current.persistLocal('second');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(2));
		expect(endpointHandler).toHaveBeenNthCalledWith(1, { rid: 'rid', draft: 'first' });
		expect(endpointHandler).toHaveBeenNthCalledWith(2, { rid: 'rid', draft: 'second' });
	});

	it('should not save the draft to the server when the thread does not exist', () => {
		const { result, endpointHandler } = renderUseDraft({ tmid: 'tmid', threadExists: false });

		act(() => {
			result.current.persistLocal('typed in deleted thread');
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should keep the draft in local storage when the thread does not exist', () => {
		const { result } = renderUseDraft({ tmid: 'tmid', threadExists: false });

		act(() => {
			result.current.persistLocal('typed in deleted thread');
			result.current.flushDraft();
		});

		expect(readLocalDraft('rid', 'tmid')).toBe('typed in deleted thread');
	});

	it('should keep discarding drafts persisted after a flush while the thread does not exist', () => {
		const { result, endpointHandler } = renderUseDraft({ tmid: 'tmid', threadExists: false });

		act(() => {
			result.current.persistLocal('first');
			result.current.flushDraft();
			result.current.persistLocal('second');
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should not save the draft when the thread stops existing after mount', () => {
		const { result, rerender, endpointHandler } = renderUseDraft({ tmid: 'tmid', threadExists: true });

		act(() => {
			result.current.persistLocal('typed before thread deletion');
		});

		rerender({ threadExists: false });

		act(() => {
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should save the draft when the thread starts existing after mount', async () => {
		const { result, rerender, endpointHandler } = renderUseDraft({ tmid: 'tmid', threadExists: false });

		rerender({ threadExists: true });

		act(() => {
			result.current.persistLocal('typed in new thread');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed in new thread', tmid: 'tmid' });
	});

	it('should still save the draft when threadExists is false but there is no tmid', async () => {
		const { result, endpointHandler } = renderUseDraft({ threadExists: false });

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed message' });
	});

	it('should flush the given value instead of the persisted draft', async () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft('edited message');
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'edited message' });
	});

	it('should clear the server draft when flushed with an empty value', async () => {
		const { result, endpointHandler } = renderUseDraft({ serverDraft: 'server draft' });

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft('');
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: '' });
	});

	it('should clear the server thread draft when flushed with an empty value', async () => {
		const { result, endpointHandler } = renderUseDraft({ tmid: 'tmid', serverDraft: 'server draft' });

		act(() => {
			result.current.persistLocal('typed in thread');
			result.current.flushDraft('');
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: '', tmid: 'tmid' });
	});

	it('should remove the local copy once the draft is cleared on the server', async () => {
		const { result } = renderUseDraft({ serverDraft: 'server draft' });

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft('');
		});

		await waitFor(() => expect(readLocalDraft('rid')).toBe(null));
	});

	it('should not call the endpoint when flushing an empty value with no server draft', () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft('');
			result.current.flushDraft('');
		});

		expect(endpointHandler).not.toHaveBeenCalled();
		expect(readLocalDraft('rid')).toBe(null);
	});

	it('should remove the local copy when the flushed value already matches the server draft', () => {
		const { result, endpointHandler } = renderUseDraft({ serverDraft: 'server draft' });

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft('server draft');
		});

		expect(endpointHandler).not.toHaveBeenCalled();
		expect(readLocalDraft('rid')).toBe(null);
	});

	it('should keep a draft persisted while the previous save is still in flight', async () => {
		let resolveSave: (() => void) | undefined;
		const endpointHandler = jest.fn(
			() =>
				new Promise<null>((resolve) => {
					resolveSave = () => resolve(null);
				}),
		);
		const { result } = renderUseDraft({ serverDraft: 'server draft', endpointHandler });

		act(() => {
			result.current.flushDraft('');
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));

		act(() => {
			result.current.persistLocal('typed while sending');
		});

		await act(async () => {
			resolveSave?.();
		});

		expect(readLocalDraft('rid')).toBe('typed while sending');
	});

	it('should keep the local copy when the save fails', async () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		const endpointHandler = jest.fn(() => Promise.reject(new Error('save failed')) as unknown as null);
		const { result } = renderUseDraft({ endpointHandler });

		await act(async () => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
		});

		expect(warn).toHaveBeenCalledTimes(1);
		expect(readLocalDraft('rid')).toBe('typed message');
	});

	it('should retry a draft whose save failed and drop the local copy once it lands', async () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		const endpointHandler = jest.fn().mockRejectedValueOnce(new Error('save failed')).mockResolvedValueOnce(null);
		const { result } = renderUseDraft({ endpointHandler });

		await act(async () => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
		});

		expect(readLocalDraft('rid')).toBe('typed message');

		await act(async () => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
		});

		expect(warn).toHaveBeenCalledTimes(1);
		expect(endpointHandler).toHaveBeenCalledTimes(2);
		expect(endpointHandler).toHaveBeenNthCalledWith(2, { rid: 'rid', draft: 'typed message' });
		expect(readLocalDraft('rid')).toBe(null);
	});

	it('should not flush the persisted draft after it was superseded by an explicit flush', async () => {
		const { result, endpointHandler } = renderUseDraft();

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft('sent message');
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledTimes(1));
		expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'sent message' });
	});
});

describe('referential stability', () => {
	it('should keep persistLocal and flushDraft identities across rerenders', () => {
		const { result, rerender } = renderUseDraft();

		const { persistLocal, flushDraft } = result.current;

		rerender({});

		expect(result.current.persistLocal).toBe(persistLocal);
		expect(result.current.flushDraft).toBe(flushDraft);
	});
});

describe('while the draft of the room is still being fetched', () => {
	it('should not save an empty or new draft over the server draft', () => {
		const { result, endpointHandler } = renderUseDraft({ draftPending: true });

		act(() => {
			result.current.persistLocal('typed message');
			result.current.flushDraft();
			result.current.discardDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should expose the draft that arrives, and keep the initial value stable', () => {
		const { result, rerender } = renderUseDraft({ draftPending: true });

		rerender({ serverDraft: 'fetched draft', draftPending: false });

		expect(result.current.lateDraft).toBe('fetched draft');
		expect(result.current.initialValue).toBe('');
	});

	it('should not expose a draft when the fetch finds none', () => {
		const { result, rerender } = renderUseDraft({ draftPending: true });

		rerender({ draftPending: false });

		expect(result.current.lateDraft).toBeUndefined();
	});

	it('should not re-save the draft that arrived and was not edited', () => {
		const { result, rerender, endpointHandler } = renderUseDraft({ draftPending: true });

		rerender({ serverDraft: 'fetched draft', draftPending: false });
		act(() => {
			result.current.persistLocal('fetched draft');
			result.current.flushDraft();
		});

		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should save what the user typed once the draft is known', async () => {
		const { result, rerender, endpointHandler } = renderUseDraft({ draftPending: true });

		act(() => {
			result.current.persistLocal('typed message');
		});
		rerender({ serverDraft: 'fetched draft', draftPending: false });
		act(() => {
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed message' }));
	});

	it('should not wipe the draft that arrives after a send emptied the composer', () => {
		const { result, rerender, endpointHandler } = renderUseDraft({ draftPending: true });

		act(() => {
			result.current.discardDraft();
		});
		rerender({ serverDraft: 'fetched draft', draftPending: false });
		act(() => {
			result.current.flushDraft();
		});

		expect(result.current.lateDraft).toBe('fetched draft');
		expect(endpointHandler).not.toHaveBeenCalled();
	});

	it('should prefer the text typed while the draft was pending over the stale server draft on a later visit', () => {
		const view = renderUseDraft({ draftPending: true });
		act(() => {
			view.result.current.persistLocal('typed while pending');
		});
		view.unmount();

		const { result } = renderUseDraft({ serverDraft: 'stale server draft' });

		expect(result.current.initialValue).toBe('typed while pending');
	});

	it('should prefer the server draft over text typed after it was known', () => {
		const view = renderUseDraft({ draftPending: true });
		act(() => {
			view.result.current.persistLocal('typed while pending');
		});
		view.rerender({ serverDraft: 'server draft', draftPending: false });
		act(() => {
			view.result.current.persistLocal('typed after');
		});
		view.unmount();

		const { result } = renderUseDraft({ serverDraft: 'server draft' });

		expect(result.current.initialValue).toBe('server draft');
	});

	it('should save the text kept from a pending visit when the user leaves without typing, and clear its marker', async () => {
		localStorage.setItem(storageKey('rid'), 'typed while pending');
		localStorage.setItem(`${storageKey('rid')}_pending`, '1');
		const { result, endpointHandler } = renderUseDraft({ serverDraft: 'stale server draft' });

		act(() => {
			result.current.flushDraft();
		});

		await waitFor(() => expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'typed while pending' }));
		await waitFor(() => expect(readLocalDraft('rid')).toBeNull());
		expect(localStorage.getItem(`${storageKey('rid')}_pending`)).toBeNull();
	});

	it('should expose the draft that arrives after the draft became pending following the mount', () => {
		const { result, rerender } = renderUseDraft();

		rerender({ draftPending: true });
		rerender({ serverDraft: 'fetched draft', draftPending: false });

		expect(result.current.lateDraft).toBe('fetched draft');
	});
});

describe('while the encryption of the room is unknown', () => {
	const render = (memoryOnly: boolean, serverDraft?: string) => {
		const endpointHandler = jest.fn(() => null);
		const view = renderHook(({ memoryOnly }) => useDraft('rid', serverDraft, undefined, true, false, memoryOnly), {
			initialProps: { memoryOnly },
			wrapper: mockAppRoot().withEndpoint('POST', '/v1/rooms.saveDraft', endpointHandler).build(),
		});
		return { ...view, endpointHandler };
	};

	it('should not bring back a saved text the user cleared meanwhile', () => {
		const { result, rerender } = render(false);
		act(() => result.current.persistLocal('typed message'));
		rerender({ memoryOnly: true });
		act(() => result.current.persistLocal(''));
		expect(readLocalDraft('rid')).toBeNull();
		rerender({ memoryOnly: false });
		expect(result.current.lateDraft).toBeUndefined();
	});

	it('should not wipe a saved draft that was never shown', () => {
		const { result, rerender, endpointHandler } = render(true, 'server draft');
		act(() => result.current.persistLocal(''));
		rerender({ memoryOnly: false });
		expect(result.current.lateDraft).toBe('server draft');
		act(() => result.current.flushDraft());
		expect(endpointHandler).not.toHaveBeenCalled();
	});
});

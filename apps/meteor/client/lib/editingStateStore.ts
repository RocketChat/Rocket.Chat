export type PendingEdit = {
	mid: string;
	text: string;
};

// Kept separate from the room draft: edit text must survive leaving and
// returning to a room without being saved as a plain draft (see #43720).
const pendingEdits = new Map<string, PendingEdit>();

const keyFor = (rid: string, tmid?: string): string => `${rid}:${tmid ?? ''}`;

export const savePendingEdit = (rid: string, tmid: string | undefined, edit: PendingEdit): void => {
	pendingEdits.set(keyFor(rid, tmid), edit);
};

export const takePendingEdit = (rid: string, tmid?: string): PendingEdit | undefined => {
	const key = keyFor(rid, tmid);
	const edit = pendingEdits.get(key);
	pendingEdits.delete(key);
	return edit;
};

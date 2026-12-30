import type { TFunction } from 'i18next';

import { backupNotices } from './backupNotices.js';

const t = ((key: string) => key) as TFunction;
const state = { total: 3, backedUp: 3, pending: false };

it.each([
	[{ state, failed: false }, 'complete'],
	[{ state, failed: false, confirmed: false }, 'uploaded'],
	[{ state, failed: true }, 'incomplete'],
	[{ state: { ...state, backedUp: 2 }, failed: false }, 'incomplete'],
	[{ state: { ...state, pending: true }, failed: true }, 'pending'],
	[{ state: { ...state, pending: true, retryAt: 1 }, failed: true }, 'retry'],
	[{ state: { ...state, rotation: 'ready' as const }, failed: false }, 'rotating'],
])('reports %j as %s, and as backed up only when complete', (progress, status) => {
	const group = backupNotices(progress, t);
	expect(group.status).toBe(status);
	expect(group.notices.some(({ id }) => id === 'matrix-backed-up')).toBe(status === 'complete');
});

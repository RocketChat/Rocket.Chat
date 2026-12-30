import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';

import { recoveryTasks, isBackupComplete } from './recoveryTasks.js';

const current = { deviceId: 'here', fingerprint: 'one', status: 'active' } as const;
const other = { deviceId: 'elsewhere', fingerprint: 'two', status: 'active' } as const;
const pending = { ...current, status: 'pending' } as const;
const active: MatrixDeviceList = {
	userId: '@test:rc',
	currentDeviceId: 'here',
	primaryDeviceId: 'here',
	devices: [current],
	recoveryEnabled: false,
};
const backup = { total: 4, backedUp: 4, pending: false };
const ready = { ...active, recoveryEnabled: true, hasBackupKey: true, backupVersion: '1', backupState: backup };

it.each([
	['DISABLED', undefined, []],
	['DISABLED', active, ['setup']],
	['DISABLED', ready, []],
	['SAVE_PASSWORD', undefined, ['save']],
	['SAVE_PASSWORD', active, ['save', 'setup']],
	['SAVE_PASSWORD', ready, ['save']],
	['READY', undefined, []],
	['READY', active, ['setup']],
	['READY', ready, []],
	['ENTER_PASSWORD', undefined, ['enter']],
	['ENTER_PASSWORD', ready, ['enter']],
	['ENTER_PASSWORD', active, ['enter', 'setup']],
	['NOT_STARTED', undefined, []],
	['LOADING_KEYS', active, ['setup']],
] as const)('offers only outstanding actions for %s and %j', (native, matrix, expected) => {
	expect(recoveryTasks(native, matrix)).toEqual(expected);
});

it.each<[Partial<MatrixDeviceList>, string]>([
	[{ devices: [pending, other] }, 'verify'],
	[{ devices: [pending] }, 'review'],
	[{ devices: [pending], recoveryEnabled: true }, 'restore'],
	[{ devices: [pending, other], recoveryEnabled: true }, 'restore'],
	[{ devices: [current, other], canSign: false }, 'request'],
	[{ canSign: false }, 'review'],
	[{ ...ready, hasBackupKey: false }, 'restore'],
	[{ ...ready, canSign: false }, 'restore'],
	[{ ...ready, backupStale: true }, 'restore'],
	[{ ...ready, backupState: { ...backup, restorePending: true } }, 'restore'],
	[{ ...ready, backupState: { ...backup, backedUp: 1 } }, 'backup'],
	[{ ...ready, backupState: { ...backup, pending: true, retryAt: 123 } }, 'backup'],
	[{ ...ready, backupState: { ...backup, rotation: 'preparing' } }, 'rotate'],
	[{ ...ready, backupState: { ...backup, rotation: 'ready' } }, 'rotate'],
	[{ ...ready, backupState: { ...backup, rotation: 'committing' } }, 'rotate'],
	[{ ...ready, identityChanges: [active.userId] }, 'review'],
])('handles access, interrupted setup and maintenance: %j', (changes, action) => {
	const matrix = { ...active, ...changes };
	expect(recoveryTasks('READY', matrix)).toEqual([action]);
});

it('prioritizes security and access without hiding other tasks', () => {
	expect(recoveryTasks('ENTER_PASSWORD', 'revoked')).toEqual(['review', 'enter']);
	expect(recoveryTasks('SAVE_PASSWORD', 'identity-reset')).toEqual(['review', 'save']);
	expect(recoveryTasks('SAVE_PASSWORD', { ...ready, backupStale: true })).toEqual(['restore', 'save']);
	expect(recoveryTasks('SAVE_PASSWORD', { ...ready, backupState: { ...backup, backedUp: 2 } })).toEqual(['save', 'backup']);
});

it('never confuses an unconfirmed key with a saved one, or an active backup with failed work', () => {
	expect(recoveryTasks('READY', ready, true)).toEqual(['rotate']);
	expect(recoveryTasks('READY', { ...ready, backupState: { ...backup, pending: true, backedUp: 1 } })).toEqual([]);
	expect(recoveryTasks('READY', { ...ready, identityChanges: ['@peer:rc'] })).toEqual([]);
	expect(recoveryTasks('READY', { ...active, devices: [] })).toEqual([]);
	expect(recoveryTasks('READY', { ...active, recoveryEnabled: undefined })).toEqual([]);
});

it('requires positive confirmation for this device before announcing a finished backup', () => {
	expect(isBackupComplete(ready)).toBe(true);
	const incomplete: Parameters<typeof isBackupComplete>[0][] = [
		undefined,
		'revoked',
		active,
		{ ...ready, backupState: undefined },
		{ ...ready, hasBackupKey: false },
		{ ...ready, backupVersion: undefined },
		{ ...ready, backupStale: true },
		{ ...ready, backupState: { ...backup, pending: true } },
		{ ...ready, backupState: { ...backup, backedUp: 2 } },
		{ ...ready, backupState: { ...backup, retryAt: 3 } },
		{ ...ready, devices: [pending] },
		{ ...ready, identityChanges: [active.userId] },
	];
	for (const state of incomplete) {
		expect(isBackupComplete(state)).toBe(false);
	}
});

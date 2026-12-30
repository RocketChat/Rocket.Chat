import type { MatrixDeviceList, VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';

export const userId = '@alice:example.org';

export const thisBrowser = {
	deviceId: 'ALICEBROWSER',
	displayName: 'Chrome on macOS',
	fingerprint: 'A'.repeat(43),
	status: 'active',
} as const;

export const otherBrowser = {
	deviceId: 'ALICELAPTOP',
	displayName: 'Firefox on Linux',
	fingerprint: 'B'.repeat(43),
	status: 'active',
} as const;

export const notSetUp: MatrixDeviceList = {
	userId,
	currentDeviceId: thisBrowser.deviceId,
	primaryDeviceId: thisBrowser.deviceId,
	canSign: true,
	devices: [thisBrowser, otherBrowser],
	recoveryEnabled: false,
};

export const backedUp: MatrixDeviceList = {
	...notSetUp,
	recoveryEnabled: true,
	hasBackupKey: true,
	backupVersion: '1',
	backupState: { total: 42, backedUp: 42, pending: false },
	offlineDelivery: 'ready',
};

export const backingUp: MatrixDeviceList = { ...backedUp, backupState: { total: 42, backedUp: 17, pending: true } };

/** This browser signed in but no other device approved it yet. */
export const awaitingApproval: MatrixDeviceList = {
	...backedUp,
	primaryDeviceId: otherBrowser.deviceId,
	canSign: false,
	hasBackupKey: false,
	backupState: undefined,
	devices: [{ ...thisBrowser, status: 'pending' }, otherBrowser],
};

const available = [{ deviceId: otherBrowser.deviceId, fingerprint: otherBrowser.fingerprint }];

export const idleVerification: VerificationState = { phase: 'idle', verified: false, devices: available };

export const activeVerification = { deviceId: otherBrowser.deviceId, flowId: 'flow', verified: false, devices: available } as const;

const peerDevice = { deviceId: 'BOBPHONE', fingerprint: 'C'.repeat(43) };

export const peerVerification = { deviceId: peerDevice.deviceId, flowId: 'flow', verified: false, devices: [peerDevice] };

export const emoji = {
	emoji: ['🐶', '🔑', '🎸', '🌵', '🚀', '⚓', '🍕'],
	emojiDescriptions: ['Dog', 'Key', 'Guitar', 'Cactus', 'Rocket', 'Anchor', 'Pizza'],
};

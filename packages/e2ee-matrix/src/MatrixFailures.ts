import type { IEditedMessage, IMessage } from '@rocket.chat/core-typings';

import { MatrixLocalKeysError } from './MatrixLocalKeys.js';
import type { MissingKeyReason } from './MatrixWithheld.js';

export class MatrixDeviceRevokedError extends Error {
	constructor(readonly identityReset = false) {
		super('Matrix device revoked');
	}
}

export class MatrixRoomKeyDeniedError extends Error {}

export class MatrixSealedAudienceChangedError extends Error {}

export class MatrixDirectoryUnavailableError extends Error {
	constructor(readonly audience?: string) {
		super('Matrix device directory temporarily unavailable');
	}
}

type Failure = MissingKeyReason | 'identity' | 'unsigned' | 'media' | 'failed' | 'revoked' | 'local-keys';
export type MatrixMessage = IMessage &
	Partial<Pick<IEditedMessage, 'editedAt' | 'editedBy'>> & { matrixError?: Failure; matrixText?: boolean };

const labels = {
	'before-reset': 'Federation_Matrix_Key_before_reset',
	'blocked': 'Federation_Matrix_Key_blocked',
	'delayed': 'Federation_Matrix_Key_delayed',
	'denied': 'Federation_Matrix_Key_denied',
	'unavailable': 'Federation_Matrix_Key_unavailable',
	'unverified': 'Federation_Matrix_Key_unverified',
	'history': 'Federation_Matrix_Key_history',
	'identity': 'Federation_Matrix_Identity_changed_read',
	'unsigned': 'Federation_Matrix_Device_unsigned',
	'local-keys': 'Federation_Matrix_Local_keys_missing',
	'media': 'Federation_Matrix_Media_unsupported',
	'not-backed-up': 'Federation_Matrix_Key_not_backed_up',
	'recovery': 'Federation_Matrix_Key_recovery',
	'revoked': 'Federation_Matrix_Device_revoked',
	'failed': 'Federation_Matrix_Decrypt_failed',
} as const satisfies Record<Failure, string>;

export const matrixReadLabel = (reason?: Failure) => (reason && Object.hasOwn(labels, reason) ? labels[reason] : 'Encrypted_message');

// The device owner can be in another tab. Match only known local conditions, never interpolate remote error details.
export function matrixFailure(error: unknown) {
	if (error instanceof MatrixLocalKeysError) return 'local-keys';
	switch (error instanceof Error && error.message) {
		case 'Matrix signing identity changed':
		case 'Matrix device identity changed':
		case 'Matrix identity changed':
		case 'Unaccepted Matrix signing identity':
		case 'Unexpected Matrix sender':
		case 'Unexpected Matrix sender identity':
		case 'Unexpected Matrix sender device':
		case 'Unaccepted Matrix device keys':
			return 'identity';
		case 'Matrix device is not signed by its owner':
			return 'unsigned';
		case 'Matrix device revoked':
			return 'revoked';
		case 'Matrix device pending or unavailable':
		case 'Matrix device pending':
		case 'Missing Matrix signing keys':
		case 'Missing current Matrix backup key':
		case 'Enter the replacement Matrix recovery key':
			return 'recovery';
		case 'Unsupported Matrix attachment':
			return 'media';
		default:
			return 'failed';
	}
}

export function matrixSendLabel(error: unknown) {
	if (error instanceof MatrixSealedAudienceChangedError) return 'Federation_Matrix_Outbox_sealed_recipients';
	const reason = matrixFailure(error);
	if (reason === 'identity') return 'Federation_Matrix_Identity_changed_send';
	if (reason === 'failed') return 'Federation_Matrix_Send_failed';
	return labels[reason];
}

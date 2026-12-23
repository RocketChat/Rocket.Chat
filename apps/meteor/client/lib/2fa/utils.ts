import type { ClipboardEvent } from 'react';

import type { MeteorErrorLike } from './types';

export const isTotpRequiredError = (
	error: unknown,
): error is MeteorErrorLike & ({ error: 'totp-required' } | { errorType: 'totp-required' }) =>
	typeof error === 'object' &&
	((error as { error?: unknown } | undefined)?.error === 'totp-required' ||
		(error as { errorType?: unknown } | undefined)?.errorType === 'totp-required');

export const isTotpInvalidError = (
	error: unknown,
): error is MeteorErrorLike & ({ error: 'totp-invalid' } | { errorType: 'totp-invalid' }) =>
	(error as { error?: unknown } | undefined)?.error === 'totp-invalid' ||
	(error as { errorType?: unknown } | undefined)?.errorType === 'totp-invalid';

export const isTotpMaxAttemptsError = (
	error: unknown,
): error is MeteorErrorLike & ({ error: 'totp-max-attempts' } | { errorType: 'totp-max-attempts' }) =>
	(error as { error?: unknown } | undefined)?.error === 'totp-max-attempts' ||
	(error as { errorType?: unknown } | undefined)?.errorType === 'totp-max-attempts';

const VERIFICATION_CODE_SEPARATORS = /[\s\-\u2010-\u2015\u2212]/g;

export const handleVerificationCodePaste = (event: ClipboardEvent<HTMLInputElement>, onValueChange: (value: string) => void): void => {
	const pasted = event.clipboardData?.getData('text') ?? '';
	const sanitized = pasted.replace(VERIFICATION_CODE_SEPARATORS, '');
	if (sanitized === pasted) {
		return;
	}

	event.preventDefault();

	const { value, selectionStart, selectionEnd } = event.currentTarget;
	const start = selectionStart ?? value.length;
	const end = selectionEnd ?? value.length;
	const nextValue = `${value.slice(0, start)}${sanitized}${value.slice(end)}`;
	const caret = start + sanitized.length;
	const expectedStart = nextValue === value ? start : nextValue.length;
	const expectedEnd = nextValue === value ? end : nextValue.length;
	const target = event.currentTarget;

	onValueChange(nextValue);
	requestAnimationFrame(() => {
		if (
			target.isConnected &&
			target.ownerDocument?.activeElement === target &&
			target.value === nextValue &&
			target.selectionStart === expectedStart &&
			target.selectionEnd === expectedEnd
		) {
			target.setSelectionRange(caret, caret);
		}
	});
};

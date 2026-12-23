import type { ClipboardEvent } from 'react';

import { handleVerificationCodePaste } from './utils';

const createPasteEvent = ({
	pastedText,
	value = '',
	selectionStart = value.length,
	selectionEnd = value.length,
}: {
	pastedText: string;
	value?: string;
	selectionStart?: number | null;
	selectionEnd?: number | null;
}) => {
	const preventDefault = jest.fn();
	const event = {
		clipboardData: {
			getData: jest.fn(() => pastedText),
		},
		currentTarget: {
			value,
			selectionStart,
			selectionEnd,
		},
		preventDefault,
	} as unknown as ClipboardEvent<HTMLInputElement>;

	return { event, preventDefault };
};

describe('handleVerificationCodePaste', () => {
	it('should remove a single hyphen from a pasted code', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({ pastedText: '123-456' });

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('123456');
	});

	it('should remove multiple hyphens from a pasted code', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({ pastedText: '-12-34-56-' });

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('123456');
	});

	it('should remove spaces and surrounding whitespace from a pasted code', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({ pastedText: ' 123\u00A0456 \n' });

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('123456');
	});

	it('should remove Unicode dashes from a pasted code', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({ pastedText: '12–34—56' });

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('123456');
	});

	it('should insert the sanitized text into the current selection range', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({
			pastedText: '2-34-5',
			value: '1996',
			selectionStart: 1,
			selectionEnd: 3,
		});

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('123456');
	});

	it('should let native paste proceed when pasted text has no hyphens', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({ pastedText: '123456' });

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).not.toHaveBeenCalled();
		expect(onValueChange).not.toHaveBeenCalled();
	});

	it('should handle pasting only hyphens', () => {
		const onValueChange = jest.fn();
		const { event, preventDefault } = createPasteEvent({ pastedText: '---', value: '12', selectionStart: 2, selectionEnd: 2 });

		handleVerificationCodePaste(event, onValueChange);

		expect(preventDefault).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('12');
	});
});

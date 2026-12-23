import type { ClipboardEvent } from 'react';

import { handleVerificationCodePaste } from './utils';

const createPasteEvent = ({
	pastedText,
	value = '',
	selectionStart = value.length,
	selectionEnd = value.length,
	isConnected = true,
	isFocused = true,
}: {
	pastedText: string;
	value?: string;
	selectionStart?: number | null;
	selectionEnd?: number | null;
	isConnected?: boolean;
	isFocused?: boolean;
}) => {
	const preventDefault = jest.fn();
	const setSelectionRange = jest.fn();
	const currentTarget: {
		value: string;
		selectionStart: number | null;
		selectionEnd: number | null;
		isConnected: boolean;
		ownerDocument: { activeElement: unknown };
		setSelectionRange: jest.Mock;
	} = {
		value,
		selectionStart,
		selectionEnd,
		isConnected,
		ownerDocument: { activeElement: null },
		setSelectionRange,
	};
	currentTarget.ownerDocument.activeElement = isFocused ? currentTarget : null;

	const event = {
		clipboardData: {
			getData: jest.fn(() => pastedText),
		},
		currentTarget,
		preventDefault,
	} as unknown as ClipboardEvent<HTMLInputElement>;

	return { event, currentTarget, preventDefault, setSelectionRange };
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

	it('should insert the sanitized text into the current selection range and restore the caret', () => {
		const rafSpy = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			cb(0);
			return 0;
		});
		const { event, currentTarget, preventDefault, setSelectionRange } = createPasteEvent({
			pastedText: '2-34-5',
			value: '1996',
			selectionStart: 1,
			selectionEnd: 3,
		});
		const onValueChange = jest.fn((nextValue: string) => {
			currentTarget.value = nextValue;
			currentTarget.selectionStart = nextValue.length;
			currentTarget.selectionEnd = nextValue.length;
		});

		try {
			handleVerificationCodePaste(event, onValueChange);

			expect(preventDefault).toHaveBeenCalledTimes(1);
			expect(onValueChange).toHaveBeenCalledWith('123456');
			expect(setSelectionRange).toHaveBeenCalledWith(5, 5);
		} finally {
			rafSpy.mockRestore();
		}
	});

	it('should skip restoring the caret if the user moves the caret or edits before the frame runs', () => {
		const frames: FrameRequestCallback[] = [];
		const rafSpy = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			frames.push(cb);
			return frames.length;
		});
		const movedCaret = createPasteEvent({ pastedText: '3-', value: '1256', selectionStart: 2, selectionEnd: 2 });
		const editedValue = createPasteEvent({ pastedText: '3-', value: '1256', selectionStart: 2, selectionEnd: 2 });

		try {
			handleVerificationCodePaste(movedCaret.event, (nextValue) => {
				movedCaret.currentTarget.value = nextValue;
				movedCaret.currentTarget.selectionStart = nextValue.length;
				movedCaret.currentTarget.selectionEnd = nextValue.length;
			});
			movedCaret.currentTarget.selectionStart = 0;
			movedCaret.currentTarget.selectionEnd = 0;

			handleVerificationCodePaste(editedValue.event, (nextValue) => {
				editedValue.currentTarget.value = nextValue;
				editedValue.currentTarget.selectionStart = nextValue.length;
				editedValue.currentTarget.selectionEnd = nextValue.length;
			});
			editedValue.currentTarget.value = '123569';
			editedValue.currentTarget.selectionStart = 6;
			editedValue.currentTarget.selectionEnd = 6;

			frames.forEach((cb) => cb(0));

			expect(movedCaret.setSelectionRange).not.toHaveBeenCalled();
			expect(editedValue.setSelectionRange).not.toHaveBeenCalled();
		} finally {
			rafSpy.mockRestore();
		}
	});

	it('should not restore the caret if the input is disconnected or unfocused before the frame runs', () => {
		const rafSpy = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			cb(0);
			return 0;
		});
		const disconnected = createPasteEvent({ pastedText: '123-456', isConnected: false });
		const unfocused = createPasteEvent({ pastedText: '123-456', isFocused: false });

		try {
			handleVerificationCodePaste(disconnected.event, (nextValue) => {
				disconnected.currentTarget.value = nextValue;
				disconnected.currentTarget.selectionStart = nextValue.length;
				disconnected.currentTarget.selectionEnd = nextValue.length;
			});
			handleVerificationCodePaste(unfocused.event, (nextValue) => {
				unfocused.currentTarget.value = nextValue;
				unfocused.currentTarget.selectionStart = nextValue.length;
				unfocused.currentTarget.selectionEnd = nextValue.length;
			});

			expect(disconnected.setSelectionRange).not.toHaveBeenCalled();
			expect(unfocused.setSelectionRange).not.toHaveBeenCalled();
		} finally {
			rafSpy.mockRestore();
		}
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

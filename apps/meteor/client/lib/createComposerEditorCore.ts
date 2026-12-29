import { withDebouncing } from '../../lib/utils/highOrderFunctions';
import type { ComposerEditor } from './chats/ChatAPI';

export type SetText = (
	text: string,
	options?: {
		selection?:
			| { readonly start?: number; readonly end?: number }
			| ((previous: { readonly start: number; readonly end: number }) => { readonly start?: number; readonly end?: number });
		skipFocus?: boolean;
	},
) => void;

export const triggerEvent = (input: HTMLElement, evt: string): void => {
	const event = new Event(evt, { bubbles: true });
	// TODO: Remove this hack for react to trigger onChange
	const tracker = (input as HTMLElement & { _valueTracker?: { setValue(value: string): void } })._valueTracker;
	if (tracker) {
		tracker.setValue(new Date().toString());
	}
	input.dispatchEvent(event);
};

type ComposerEditorCoreParams = {
	input: HTMLElement;
	initialValue: string;
	save: () => void;
	discardDraft: () => void;
	isEditing: () => boolean;
	setText: SetText;
	focus: ComposerEditor['focus'];
};

type ComposerEditorCore = Pick<ComposerEditor, 'release' | 'insertText' | 'insertNewLine' | 'clear' | 'focus'>;

export const createComposerEditorCore = ({
	input,
	initialValue,
	save,
	discardDraft,
	isEditing,
	setText,
	focus,
}: ComposerEditorCoreParams): ComposerEditorCore => {
	const insertText = (text: string): void => {
		setText(text, {
			selection: ({ start }) => ({
				start: start + text.length,
				end: start + text.length,
			}),
		});
	};

	const clear = (): void => {
		setText('');
		discardDraft();
	};

	const insertNewLine = (): void => insertText('\n');

	let leftWhileEditing = false;

	const persist = withDebouncing({ wait: 300 })(() => {
		if (leftWhileEditing || isEditing()) {
			return;
		}

		save();
	});

	// The edit ends right after the composer is left, before the pending save runs.
	const release = (): void => {
		leftWhileEditing = isEditing();
		input.removeEventListener('input', persist);
	};

	setText(initialValue, {
		skipFocus: true,
	});

	input.addEventListener('input', persist);

	return {
		release,
		insertText,
		insertNewLine,
		clear,
		focus,
	};
};

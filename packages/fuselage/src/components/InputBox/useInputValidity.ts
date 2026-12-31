import type { RefCallback } from 'react';
import { startTransition, useCallback, useLayoutEffect, useRef, useState } from 'react';

import { observeFieldsets } from '../../helpers/fieldsetDisabled';

export type InputValidity = {
	invalid: boolean;
	disabled: boolean;
};

type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const read = (element: FieldElement): InputValidity => ({
	invalid: Boolean(element.validity && !element.validity.valid),
	disabled: element.matches(':disabled'),
});

const same = (a: InputValidity, b: InputValidity) => a.invalid === b.invalid && a.disabled === b.disabled;

/**
 * Whether a field is invalid and whether it is disabled, as its element reports them, so the field and its input box
 * can look the part: a custom validity message, a native constraint and a disabled fieldset around it all count. The
 * `error` becomes the field's custom validity message; with no `error`, a message set by someone else is left alone.
 */
export const useInputValidity = (error: string | undefined): [InputValidity, RefCallback<FieldElement>] => {
	const [validity, setValidity] = useState<InputValidity>({ invalid: Boolean(error), disabled: false });
	// The field the ref is on, read back after each render
	const fieldRef = useRef<FieldElement | null>(null);
	// The message this hook last set, which it clears once `error` is gone
	const ownMessageRef = useRef<string | undefined>(undefined);
	// The `error` of the last render, for the listeners
	const errorRef = useRef(error);

	const update = useCallback((element: FieldElement) => {
		// A disabled field reports no message, so its own is cleared once the field is enabled again; a message someone
		// else set after it stays
		if (!errorRef.current && ownMessageRef.current && !element.matches(':disabled')) {
			if (element.validationMessage === ownMessageRef.current) {
				element.setCustomValidity('');
			}
			ownMessageRef.current = undefined;
		}

		const next = read(element);
		setValidity((current) => (same(current, next) ? current : next));
	}, []);

	// Props a render changes, like `required`, `disabled` or a controlled value, can change the validity
	useLayoutEffect(() => {
		const element = fieldRef.current;
		if (!element) {
			return;
		}

		errorRef.current = error;
		if (error) {
			element.setCustomValidity(error);
			ownMessageRef.current = error;
		}

		update(element);
	});

	const ref = useCallback(
		(element: FieldElement) => {
			fieldRef.current = element;

			const handleChange = () => update(element);
			// A browser lets React render between this listener and React's own, which would put the old value back in a
			// controlled field before its `onChange` reads the new one
			const handleInput = () => startTransition(handleChange);
			const events = ['input', 'change', 'invalid'] as const;
			events.forEach((event) => element.addEventListener(event, handleInput));

			// A form resets its fields once the `reset` event is over, after the microtasks it queued
			let resetTimer: ReturnType<typeof setTimeout> | undefined;
			const handleReset = () => {
				clearTimeout(resetTimer);
				resetTimer = setTimeout(handleChange);
			};
			const { form } = element;
			form?.addEventListener('reset', handleReset);

			const stopObserving = observeFieldsets(element, handleChange);

			return () => {
				events.forEach((event) => element.removeEventListener(event, handleInput));
				form?.removeEventListener('reset', handleReset);
				clearTimeout(resetTimer);
				stopObserving();
				fieldRef.current = null;
			};
		},
		[update],
	);

	return [validity, ref];
};

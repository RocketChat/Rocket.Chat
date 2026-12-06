import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

export type InputValidity = {
	invalid: boolean;
	disabled: boolean;
};

type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const read = (element: FieldElement | null): InputValidity => ({
	invalid: Boolean(element?.validity && !element.validity.valid),
	disabled: Boolean(element?.matches(':disabled')),
});

/**
 * Whether a field is invalid and whether it is disabled, as its element reports them, so the field and its input box
 * can look the part: a custom validity message, a native constraint and a disabled fieldset around it all count.
 */
export const useInputValidity = (ref: RefObject<FieldElement | null>, error: string | undefined): InputValidity => {
	const [validity, setValidity] = useState<InputValidity>({ invalid: Boolean(error), disabled: false });

	useLayoutEffect(() => {
		ref.current?.setCustomValidity?.(error || '');
	}, [ref, error]);

	// Props a render changes, like `required`, `disabled` or a controlled value, are read back after every render
	// oxlint-disable-next-line react-hooks/exhaustive-deps -- any prop of the field can change its validity, and the setter keeps the state when nothing did
	useLayoutEffect(() => {
		const next = read(ref.current);
		setValidity((current) => (current.invalid === next.invalid && current.disabled === next.disabled ? current : next));
	});

	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) {
			return;
		}

		const update = () => {
			const next = read(element);
			setValidity((current) => (current.invalid === next.invalid && current.disabled === next.disabled ? current : next));
		};

		const events = ['input', 'change', 'invalid'] as const;
		events.forEach((event) => element.addEventListener(event, update));
		// The form resets its fields after the event
		const reset = () => queueMicrotask(update);
		element.form?.addEventListener('reset', reset);

		return () => {
			events.forEach((event) => element.removeEventListener(event, update));
			element.form?.removeEventListener('reset', reset);
		};
	}, [ref]);

	return validity;
};

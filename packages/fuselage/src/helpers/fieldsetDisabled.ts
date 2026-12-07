/**
 * Whether an element is disabled, by its own `disabled` or by a disabled fieldset around it, as the page reports it: a
 * fieldset leaves the content of its first legend enabled.
 */
export const isElementDisabled = (element: Element): boolean => {
	if (element.matches(':disabled')) {
		return true;
	}

	for (
		let fieldset = element.closest('fieldset:disabled');
		fieldset;
		fieldset = fieldset.parentElement?.closest('fieldset:disabled') ?? null
	) {
		if (!fieldset.querySelector(':scope > legend')?.contains(element)) {
			return true;
		}
	}

	return false;
};

/**
 * Calls back whenever a fieldset around the element is disabled or enabled, or its children change, which can change
 * its first legend, until the returned function is called.
 */
export const observeFieldsets = (element: Element, onChange: () => void): (() => void) => {
	const observer = new MutationObserver(onChange);

	for (let fieldset = element.parentElement?.closest('fieldset'); fieldset; fieldset = fieldset.parentElement?.closest('fieldset')) {
		observer.observe(fieldset, { attributes: true, attributeFilter: ['disabled'], childList: true });
	}

	return () => observer.disconnect();
};

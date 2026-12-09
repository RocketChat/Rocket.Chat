/** Runs a shortcut once per press, and keeps the browser from also acting on it. */
export const onShortcut =
	(action: () => void) =>
	(event: KeyboardEvent): void => {
		event.preventDefault();

		if (!event.repeat) {
			action();
		}
	};

/** Whether the keyboard layout reported a Latin letter for the key, as opposed to a symbol or another script. */
export const isLatinLetter = (key: string): boolean => /^[a-z]$/i.test(key);

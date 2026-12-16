/** Runs a shortcut once per press, and keeps the browser from also acting on it. */
export const onShortcut =
	(action: () => void) =>
	(event: KeyboardEvent): void => {
		event.preventDefault();

		if (!event.repeat) {
			action();
		}
	};

/**
 * Whether the press reported one of the letters a shortcut is spelled with, A to Z. An accented letter does not
 * count: it is what AltGr types on many layouts, on the key of the plain letter the shortcut names.
 */
export const isShortcutLetter = (key: string): boolean => /^[a-z]$/i.test(key);

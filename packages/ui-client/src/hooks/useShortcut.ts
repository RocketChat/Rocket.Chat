import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { shortcutRegistry } from '../lib/shortcutRegistry.js';
import type { ShortcutEvent, ShortcutScope, ShortcutSnapshot } from '../lib/shortcutRegistry.js';

type UseShortcutOptions = {
	scope?: ShortcutScope;
	event?: ShortcutEvent;
	label?: string;
	descriptionKey?: string;
	category?: string;
	ignoreInputs?: boolean;
	fallback?: boolean;
};

export const useShortcut = (key: string, handler: (event: KeyboardEvent) => void, options: UseShortcutOptions = {}): void => {
	const { scope = 'workspace', event = 'keydown', label, descriptionKey, category, ignoreInputs = true, fallback = false } = options;
	const stableHandler = useStableCallback(handler);

	useEffect(
		() =>
			shortcutRegistry.registerShortcut({
				key,
				event,
				handler: stableHandler,
				scope,
				label,
				descriptionKey,
				category,
				ignoreInputs,
				fallback,
			}),
		[key, event, stableHandler, scope, label, descriptionKey, category, ignoreInputs, fallback],
	);
};

/**
 * A shortcut that lasts for as long as a single key is held. `onPress` answers whether the hold began; `onRelease`
 * then runs exactly once, when the key comes up, the window loses the focus or the caller goes away.
 */
export const useHoldShortcut = (
	key: string,
	onPress: (event: KeyboardEvent) => boolean,
	onRelease: () => void,
	options: Omit<UseShortcutOptions, 'event'> = {},
): void => {
	const held = useRef(false);

	const release = useStableCallback(() => {
		if (!held.current) {
			return;
		}
		held.current = false;
		onRelease();
	});

	useShortcut(
		key,
		(event) => {
			if (held.current) {
				event.preventDefault();
				return;
			}

			if (!event.repeat && onPress(event)) {
				event.preventDefault();
				held.current = true;
			}
		},
		options,
	);

	// Whatever else is held by then, and wherever the focus has gone since.
	useShortcut(`[Shift]+[Control]+[Alt]+[Meta]+${key}`, release, { scope: options.scope, event: 'keyup', ignoreInputs: false });

	// A key let go while another window has the focus never reports it, so losing the focus counts as letting go.
	useEffect(() => {
		window.addEventListener('blur', release);

		return () => {
			window.removeEventListener('blur', release);
			release();
		};
	}, [release]);
};

export const useRegisteredShortcuts = (): ShortcutSnapshot =>
	useSyncExternalStore(shortcutRegistry.subscribe, shortcutRegistry.getSnapshot);

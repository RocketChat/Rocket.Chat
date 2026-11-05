import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect, useSyncExternalStore } from 'react';

import { shortcutRegistry } from '../lib/shortcutRegistry.js';
import type { ShortcutScope, ShortcutSnapshot } from '../lib/shortcutRegistry.js';

type UseShortcutOptions = {
	scope?: ShortcutScope;
	label?: string;
	descriptionKey?: string;
	category?: string;
	ignoreInputs?: boolean;
};

export const useShortcut = (key: string, handler: (event: KeyboardEvent) => void, options: UseShortcutOptions = {}): void => {
	const { scope = 'workspace', label, descriptionKey, category, ignoreInputs = true } = options;
	const stableHandler = useStableCallback(handler);

	useEffect(
		() => shortcutRegistry.registerShortcut({ key, handler: stableHandler, scope, label, descriptionKey, category, ignoreInputs }),
		[key, stableHandler, scope, label, descriptionKey, category, ignoreInputs],
	);
};

export const useRegisteredShortcuts = (): ShortcutSnapshot =>
	useSyncExternalStore(shortcutRegistry.subscribe, shortcutRegistry.getSnapshot);

import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect, useSyncExternalStore } from 'react';

import { shortcutRegistry } from '../lib/shortcutRegistry';
import type { ShortcutScope, ShortcutSnapshot } from '../lib/shortcutRegistry';

type UseShortcutOptions = {
	scope?: ShortcutScope;
	label?: string;
	category?: string;
	ignoreInputs?: boolean;
};

export const useShortcut = (key: string, handler: (event: KeyboardEvent) => void, options: UseShortcutOptions = {}): void => {
	const { scope = 'workspace', label, category, ignoreInputs = true } = options;
	const stableHandler = useStableCallback(handler);

	useEffect(
		() => shortcutRegistry.registerShortcut({ key, handler: stableHandler, scope, label, category, ignoreInputs }),
		[key, stableHandler, scope, label, category, ignoreInputs],
	);
};

export const useRegisteredShortcuts = (): ShortcutSnapshot => useSyncExternalStore(shortcutRegistry.subscribe, shortcutRegistry.getSnapshot);

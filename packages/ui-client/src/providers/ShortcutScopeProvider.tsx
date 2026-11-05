import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { shortcutRegistry } from '../lib/shortcutRegistry.js';
import type { ShortcutScope } from '../lib/shortcutRegistry.js';

type ShortcutScopeProviderProps = {
	scope: ShortcutScope;
	children: ReactNode;
};

export const ShortcutScopeProvider = ({ scope, children }: ShortcutScopeProviderProps) => {
	useEffect(() => shortcutRegistry.pushScope(scope), [scope]);

	return <>{children}</>;
};

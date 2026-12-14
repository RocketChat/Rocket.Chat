import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { shortcutRegistry } from '../lib/shortcutRegistry';
import type { ShortcutScope } from '../lib/shortcutRegistry';

type ShortcutScopeProviderProps = {
	scope: ShortcutScope;
	children: ReactNode;
};

export const ShortcutScopeProvider = ({ scope, children }: ShortcutScopeProviderProps) => {
	useEffect(() => shortcutRegistry.pushScope(scope), [scope]);

	return <>{children}</>;
};

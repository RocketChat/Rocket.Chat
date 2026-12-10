declare module '@rocket.chat/fuselage-ui-kit' {
	import type { Block } from '@rocket.chat/ui-kit';
	import type { ReactElement } from 'react';

	export type UiKitAction = { appId?: string; blockId?: string; actionId: string; value?: string };

	export function UiKitMessage(props: {
		blocks: readonly Block[];
		onAction?: (action: UiKitAction) => void;
	}): ReactElement;
}

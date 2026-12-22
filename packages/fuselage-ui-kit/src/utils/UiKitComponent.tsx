import type * as UiKit from '@rocket.chat/ui-kit';

import type { UiKitAttachment, UiKitBanner, UiKitContextualBar, UiKitMessage, UiKitModal } from '../surfaces';

export type UiKitComponentProps = {
	render: typeof UiKitAttachment | typeof UiKitBanner | typeof UiKitMessage | typeof UiKitModal | typeof UiKitContextualBar;
	blocks: UiKit.LayoutBlock[];
};

export const UiKitComponent = ({ render, blocks }: UiKitComponentProps) => render(blocks);

import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { Box } from '@rocket.chat/fuselage';
import { UiKitAttachment as UiKitAttachmentSurfaceRender, UiKitComponent, UiKitContext } from '@rocket.chat/fuselage-ui-kit';
import type { MessageSurfaceLayout } from '@rocket.chat/ui-kit';

import { useMessageBlockContextValue } from './useMessageBlockContextValue';

export type UiKitAttachmentBlockProps = {
	rid: IRoom['_id'];
	mid: IMessage['_id'];
	blocks: MessageSurfaceLayout;
};

/** Blocks of a message that sit inside one of its attachments, so they are laid out as part of it. */
const UiKitAttachmentBlock = ({ rid, mid, blocks }: UiKitAttachmentBlockProps) => {
	const contextValue = useMessageBlockContextValue(rid, mid);

	return (
		<Box marginBlockStart='x4'>
			<UiKitContext.Provider value={contextValue}>
				<UiKitComponent render={UiKitAttachmentSurfaceRender} blocks={blocks} />
			</UiKitContext.Provider>
		</Box>
	);
};

export default UiKitAttachmentBlock;

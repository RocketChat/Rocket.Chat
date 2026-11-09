import { useMemo, type ReactNode } from 'react';

import { MessageMediaTileContext, type MessageMediaTileSlot } from './MessageMediaContext.js';

type MessageMediaMosaicCellProps = Omit<MessageMediaTileSlot, 'tabIndex' | 'activate'> & {
	active: boolean;
	activate: (index: number) => void;
	children: ReactNode;
};

// keeps unchanged tiles from re-rendering when the active tile moves
const MessageMediaMosaicCell = ({
	index,
	active,
	span,
	hidden,
	overflowLabel,
	activate,
	repair,
	children,
}: MessageMediaMosaicCellProps) => {
	const slot = useMemo<MessageMediaTileSlot>(
		() => ({ index, tabIndex: active ? 0 : -1, span, hidden, overflowLabel, activate: () => activate(index), repair }),
		[index, active, span, hidden, overflowLabel, activate, repair],
	);
	return <MessageMediaTileContext.Provider value={slot}>{children}</MessageMediaTileContext.Provider>;
};

export default MessageMediaMosaicCell;

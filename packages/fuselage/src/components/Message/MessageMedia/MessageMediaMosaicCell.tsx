import { useMemo, type ReactNode } from 'react';

import { MessageMediaTileContext, type MessageMediaTileSlot } from './MessageMediaContext';

type MessageMediaMosaicCellProps = Omit<MessageMediaTileSlot, 'tabIndex' | 'activate'> & {
	active: boolean;
	activate: (index: number) => void;
	children: ReactNode;
};

// one cell's slot, rebuilt only when what it says about its tile changes
const MessageMediaMosaicCell = ({ index, active, span, hidden, overflowLabel, activate, children }: MessageMediaMosaicCellProps) => {
	const slot = useMemo<MessageMediaTileSlot>(
		() => ({ index, tabIndex: active ? 0 : -1, span, hidden, overflowLabel, activate: () => activate(index) }),
		[index, active, span, hidden, overflowLabel, activate],
	);
	return <MessageMediaTileContext.Provider value={slot}>{children}</MessageMediaTileContext.Provider>;
};

export default MessageMediaMosaicCell;

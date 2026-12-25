import { createContext } from 'react';

/** What an album tells the tile in each of its cells, so a tile works even inside the app's own wrapper. */
export type MessageMediaTileSlot = {
	index: number;
	tabIndex: 0 | -1;
	span: 'none' | 'rows' | 'two';
	hidden: number;
	overflowLabel?: (alt: string, count: number) => string;
	activate: () => void;
	/** Moves the album's tab stop when a tile leaves the tab order or the album on its own. */
	repair: () => void;
};

export const MessageMediaTileContext = createContext<MessageMediaTileSlot | undefined>(undefined);

/** What a file list tells the item in each of its rows. */
export const MessageFileListItemContext = createContext<{ divided: boolean } | undefined>(undefined);

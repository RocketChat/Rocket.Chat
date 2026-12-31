import type { Keys as IconName } from '@rocket.chat/icons';
import type { ReactNode } from 'react';

import type { ActionContract } from '../../../types/Attributes.contract';
import type { ContainerContract } from '../../../types/Container.contract';

export type MessageMediaTileContract = ActionContract & {
	src?: string;
	/**
	 * Names the image; it also names the tile's button unless `aria-label` says more, as the hidden count of an overflow tile.
	 * Required because the image itself is hidden from assistive technology: leave it empty only when `aria-label` names the tile.
	 */
	alt: string;
	/** Covers the tile with a "+N" count, for the last tile of an album that holds more. */
	overflowCount?: number;
	/** A `MessageToolbar` with the image's actions, shown over the tile's top end while it is hovered or holds the focus */
	toolbar?: ReactNode;
	/** The rows the tile takes in a `MessageMediaMosaic`, which sets it on the large tile, or on every tile of a compact album of two or fewer. */
	span?: 'none' | 'rows' | 'two';
};

/** The album is a group: name it with `aria-label`, as "Album, 7 images", so a screen reader announces what it holds. */
export type MessageMediaMosaicContract = ContainerContract & {
	/** `compact` is the narrow grid for small screens. */
	variant?: 'desktop' | 'compact';
	/**
	 * Names the last tile shown when the desktop grid hides some, from that tile's `alt` (empty when it has none) and the
	 * count its badge shows, as "Offsite 5, 2 more". A tile's own `aria-label` wins.
	 */
	overflowLabel?: (alt: string, count: number) => string;
};

export type MessageFileListContract = ContainerContract;

export type MessageFileListItemContract = Pick<ContainerContract, 'role'> & {
	icon: IconName;
	iconBackground?: 'danger' | 'success' | 'info';
	/** The file's name, or a link that opens it. */
	title: ReactNode;
	subtitle?: string;
	/** Actions at the end of the row. */
	actions?: ReactNode;
	/** Draws the rule under the row; a `MessageFileList` sets it on every item but the last. */
	divided?: boolean;
};

export type MessageMediaMetaContract = ContainerContract & {
	/** The kind of media the album holds, shown before the text. */
	icon?: IconName;
	/** A `LinkButton` after the text, set off by a middle dot. */
	action?: ReactNode;
};

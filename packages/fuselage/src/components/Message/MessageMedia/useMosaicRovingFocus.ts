import { isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export const cellKey = (cell: ReactNode, index: number) => (isValidElement(cell) && cell.key !== null ? String(cell.key) : String(index));

// the album reads in the page's direction, so it takes the horizontal arrows only, and leaves Up and Down to the message list
const stepFor = (key: string, rtl: boolean) => {
	switch (key) {
		case 'ArrowRight':
			return rtl ? -1 : 1;
		case 'ArrowLeft':
			return rtl ? 1 : -1;
		case 'Home':
			return -Infinity;
		case 'End':
			return Infinity;
		default:
			return undefined;
	}
};

// the tiles a key can move to, in album order: a tile out of the tab order is skipped
// this album's own tiles, never those of an album nested in one of its cells
const ownTiles = (frame: HTMLElement, selector: string) =>
	[...frame.querySelectorAll<HTMLElement>(selector)].filter((tile) => tile.closest('.rcx-message-media__mosaic') === frame);

const reachableTiles = (frame: HTMLElement) =>
	ownTiles(frame, '[data-mosaic-index]:not([data-mosaic-skip])').sort(
		(a, b) => Number(a.dataset.mosaicIndex) - Number(b.dataset.mosaicIndex),
	);

// the tile a key lands on, from the active one; it stays put at either end
const targetOf = (tiles: HTMLElement[], from: number, step: number) => {
	if (step === -Infinity) {
		return tiles[0];
	}
	if (step === Infinity) {
		return tiles[tiles.length - 1];
	}
	const position = tiles.findIndex((tile) => Number(tile.dataset.mosaicIndex) === from);
	return tiles[Math.min(Math.max(position + step, 0), tiles.length - 1)];
};

/** Keeps an album one tab stop on the web: the horizontal arrows, Home and End move the focus between its tiles. */
export const useMosaicRovingFocus = (
	cells: ReactNode[],
	children: ReactNode,
	onKeyDown: ((event: KeyboardEvent<HTMLDivElement>) => void) | undefined,
) => {
	const count = cells.length;
	const [active, setActive] = useState<{ key: string; index: number }>();
	const frameRef = useRef<HTMLDivElement>(null);

	const keyedIndex = active ? cells.findIndex((cell, index) => cellKey(cell, index) === active.key) : -1;
	const activeIndex = keyedIndex !== -1 ? keyedIndex : Math.min(active?.index ?? 0, Math.max(count - 1, 0));

	const cellsRef = useRef(cells);
	useLayoutEffect(() => {
		cellsRef.current = cells;
	});
	const activate = useCallback((index: number) => setActive({ key: cellKey(cellsRef.current[index], index), index }), []);

	// the active tile may have left the tab order: hand the album's tab stop to the first tile still in it
	const repair = useCallback(() => {
		const frame = frameRef.current;
		if (!frame || ownTiles(frame, '[data-mosaic-index]:not([data-mosaic-skip])[tabindex="0"]').length > 0) {
			return;
		}
		const first = reachableTiles(frame)[0];
		if (first) {
			activate(Number(first.dataset.mosaicIndex));
		}
	}, [activate]);

	useEffect(repair, [repair, activeIndex, count, children]);

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		onKeyDown?.(event);
		const frame = frameRef.current;
		const onTile =
			event.target instanceof HTMLElement &&
			event.target.dataset.mosaicIndex !== undefined &&
			event.target.closest('.rcx-message-media__mosaic') === frame;
		if (!frame || event.defaultPrevented || !onTile) {
			return;
		}
		const step = stepFor(event.key, getComputedStyle(frame).direction === 'rtl');
		if (step === undefined) {
			return;
		}
		event.preventDefault();
		const target = targetOf(reachableTiles(frame), activeIndex, step);
		if (target) {
			activate(Number(target.dataset.mosaicIndex));
			target.focus();
		}
	};

	return { frameRef, activeIndex, activate, repair, handleKeyDown };
};

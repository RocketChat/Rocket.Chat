const MAX_TILES_PER_ROW = 3;
const LONE_TILE_PENALTY = 1;

export type JustifiedRowsOptions = {
	/** The width the rows fill, in pixels. */
	width: number;
	/** The height a row should come closest to at that width, in pixels. */
	targetHeight: number;
	/** The space between two tiles of a row, in pixels. */
	gap: number;
};

/**
 * Splits tiles, in order, into rows that each fill the width at one height, so every tile keeps its own shape.
 * Returns how many tiles each row takes. Rows are picked to stay close to the target height, with at most
 * three tiles each, and a tile is left alone on a row only when nothing else fits.
 */
export const getJustifiedRows = (aspectRatios: number[], { width, targetHeight, gap }: JustifiedRowsOptions): number[] => {
	const count = aspectRatios.length;

	const rowCost = (from: number, to: number): number => {
		const tiles = to - from;
		if (tiles > MAX_TILES_PER_ROW) {
			return Infinity;
		}

		const ratioSum = aspectRatios.slice(from, to).reduce((sum, ratio) => sum + ratio, 0);
		const height = (width - gap * (tiles - 1)) / ratioSum;
		const penalty = tiles === 1 && count > 1 ? LONE_TILE_PENALTY : 0;

		return ((height - targetHeight) / targetHeight) ** 2 + penalty;
	};

	const bestCost = [0];
	const rowStart = [0];

	for (let to = 1; to <= count; to++) {
		bestCost[to] = Infinity;
		for (let from = Math.max(0, to - MAX_TILES_PER_ROW); from < to; from++) {
			const cost = bestCost[from] + rowCost(from, to);
			if (cost < bestCost[to]) {
				bestCost[to] = cost;
				rowStart[to] = from;
			}
		}
	}

	const rows: number[] = [];
	for (let end = count; end > 0; end = rowStart[end]) {
		rows.unshift(end - rowStart[end]);
	}

	return rows;
};

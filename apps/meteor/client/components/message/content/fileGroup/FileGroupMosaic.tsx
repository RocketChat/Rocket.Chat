import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import { useAttachmentDimensions } from '@rocket.chat/ui-contexts';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { Children, useMemo } from 'react';

import { getJustifiedRows } from './getJustifiedRows';

const GAP = 4;

const mosaic = css`
	display: flex;
	flex-direction: column;
	gap: ${GAP}px;
	width: 100%;
`;

const row = css`
	display: flex;
	gap: ${GAP}px;
`;

export type FileGroupMosaicProps = {
	aspectRatios: number[];
	children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<'div'>, 'color' | 'is'>;

const FileGroupMosaic = ({ aspectRatios, children, className, ...props }: FileGroupMosaicProps) => {
	const limits = useAttachmentDimensions();
	const tiles = Children.toArray(children);

	const rows = useMemo(() => {
		const sizes = getJustifiedRows(aspectRatios, { width: limits.width, targetHeight: limits.width / 2, gap: GAP });
		return sizes.map((size, index) => {
			const start = sizes.slice(0, index).reduce((sum, previous) => sum + previous, 0);
			return [start, start + size] as const;
		});
	}, [aspectRatios, limits.width]);

	return (
		<Box role='list' maxWidth={limits.width} className={[mosaic, className]} {...props}>
			{rows.map(([start, end]) => (
				<Box key={start} className={row}>
					{tiles.slice(start, end)}
				</Box>
			))}
		</Box>
	);
};

export default FileGroupMosaic;

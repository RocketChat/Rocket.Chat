import { useResizeObserver } from '@rocket.chat/fuselage-hooks';
import type { HTMLAttributes, ReactNode } from 'react';
import { Children, useMemo } from 'react';

import { getJustifiedRows } from './getJustifiedRows';
import { cx } from '../../../helpers/composeClassNames';

const MAX_WIDTH = 368;

export type MessageFileGroupMosaicProps = {
	aspectRatios: number[];
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

function MessageFileGroupMosaic({ aspectRatios, children, className, ...props }: MessageFileGroupMosaicProps) {
	const { ref, borderBoxSize } = useResizeObserver<HTMLDivElement>({ debounceDelay: 100 });
	const width = Math.min(borderBoxSize.inlineSize || MAX_WIDTH, MAX_WIDTH);
	const tiles = Children.toArray(children);

	const rows = useMemo(() => {
		const sizes = getJustifiedRows(aspectRatios, { width, targetHeight: width / 2, gap: 4 });
		return sizes.map((size, index) => {
			const start = sizes.slice(0, index).reduce((sum, previous) => sum + previous, 0);
			return [start, start + size] as const;
		});
	}, [aspectRatios, width]);

	return (
		<div ref={ref} role='list' {...props} className={cx('rcx-message-file-group__mosaic', className)}>
			{rows.map(([start, end]) => (
				<div key={start} className='rcx-message-file-group__row'>
					{tiles.slice(start, end)}
				</div>
			))}
		</div>
	);
}

export default MessageFileGroupMosaic;

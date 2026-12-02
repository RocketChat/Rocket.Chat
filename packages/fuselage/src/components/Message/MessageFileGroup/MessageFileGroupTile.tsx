import type { CSSProperties, HTMLAttributes, ReactNode, RefAttributes } from 'react';

import { cx } from '../../../helpers/composeClassNames';

export type MessageFileGroupTileProps = HTMLAttributes<HTMLDivElement> &
	RefAttributes<HTMLDivElement> & {
		aspectRatio: number;
		naturalWidth?: number;
		highlighted?: boolean;
		overflowCount?: number;
		badges?: ReactNode;
	};

function MessageFileGroupTile({
	aspectRatio,
	naturalWidth,
	highlighted,
	overflowCount = 0,
	badges,
	children,
	className,
	style,
	...props
}: MessageFileGroupTileProps) {
	return (
		<div
			role='listitem'
			{...props}
			className={cx(
				'rcx-message-file-group__tile',
				{
					'rcx-message-file-group__tile--natural': naturalWidth !== undefined,
					'rcx-message-file-group__tile--highlighted': !!highlighted,
				},
				className,
			)}
			style={
				{
					'--rcx-message-file-group-tile-ratio': aspectRatio,
					...(naturalWidth !== undefined && { '--rcx-message-file-group-tile-natural-width': naturalWidth }),
					...style,
				} as CSSProperties
			}
		>
			{children}
			{overflowCount > 0 && (
				<span className='rcx-message-file-group__tile-overflow' aria-hidden='true'>
					+{overflowCount}
				</span>
			)}
			{overflowCount === 0 && badges && <div className='rcx-message-file-group__tile-badges'>{badges}</div>}
		</div>
	);
}

export default MessageFileGroupTile;

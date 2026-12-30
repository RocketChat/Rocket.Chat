import { Box } from '@rocket.chat/fuselage';
import type { DragEventHandler, ReactNode } from 'react';

export type DropTargetFrameProps = {
	danger: boolean;
	onDragLeave: DragEventHandler<HTMLElement>;
	onDragOver: DragEventHandler<HTMLElement>;
	onDrop: DragEventHandler<HTMLElement>;
	children: ReactNode;
};

/**
 * Covers its positioned parent with a dashed drop area and a large message while files are dragged over it.
 */
const DropTargetFrame = ({ danger, onDragLeave, onDragOver, onDrop, children }: DropTargetFrameProps) => (
	<Box
		data-qa='DropTargetOverlay'
		position='absolute'
		zIndex={1_000_000}
		inset={0}
		display='flex'
		alignItems='center'
		justifyContent='center'
		fontScale='hero'
		textAlign='center'
		backgroundColor='surface-overlay'
		borderWidth='large'
		borderStyle='dashed'
		borderColor='currentColor'
		color={danger ? 'danger' : 'default'}
		onDragLeave={onDragLeave}
		onDragOver={onDragOver}
		onDrop={onDrop}
	>
		{children}
	</Box>
);

export default DropTargetFrame;

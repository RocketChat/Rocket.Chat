import type { DragEvent, MouseEvent, ReactNode } from 'react';

export type RoomMessagesFrameProps = {
	id: string;
	admin: boolean;
	onClick?: (event: MouseEvent<HTMLElement>) => void;
	onDragEnter: (event: DragEvent<Element>) => void;
	onDragLeave: (event: DragEvent<Element>) => void;
	children: ReactNode;
};

/**
 * The room's message area with its composer, in the elements the legacy room styles target, and the drop zone for files.
 */
const RoomMessagesFrame = ({ id, admin, onClick, onDragEnter, onDragLeave, children }: RoomMessagesFrameProps) => (
	<section role='presentation' className={`messages-container flex-tab-main-content ${admin ? 'admin' : ''}`} id={id} onClick={onClick}>
		<div className='messages-container-wrapper'>
			<div className='messages-container-main' onDragEnter={onDragEnter} onDragLeave={onDragLeave}>
				{children}
			</div>
		</div>
	</section>
);

export default RoomMessagesFrame;

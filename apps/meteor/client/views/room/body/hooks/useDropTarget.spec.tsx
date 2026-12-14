import { mockAppRoot } from '@rocket.chat/mock-providers';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';

import { useDropTarget } from './useDropTarget';
import DropTargetOverlay from '../DropTargetOverlay';

const RoomWithDropTarget = () => {
	const { triggerProps, overlayProps } = useDropTarget();

	return (
		<>
			<section aria-label='Room' {...triggerProps}>
				<DropTargetOverlay enabled {...overlayProps} />
				<p>Messages</p>
			</section>
			<nav aria-label='Sidebar' />
		</>
	);
};

const dragLeave = (element: Element, relatedTarget: Element | null) => {
	const event = createEvent.dragLeave(element, { dataTransfer: { types: ['Files'] } });
	Object.defineProperty(event, 'relatedTarget', { value: relatedTarget });
	fireEvent(element, event);
};

const startDragOverRoom = () => {
	render(<RoomWithDropTarget />, { wrapper: mockAppRoot().build() });
	fireEvent.dragEnter(screen.getByRole('region', { name: 'Room' }), { dataTransfer: { types: ['Files'] } });
	expect(screen.getByRole('dialog')).toBeInTheDocument();
};

describe('useDropTarget', () => {
	it('keeps the drop overlay while the drag moves inside the room', () => {
		startDragOverRoom();

		dragLeave(screen.getByRole('region', { name: 'Room' }), screen.getByText('Messages'));

		expect(screen.getByRole('dialog')).toBeInTheDocument();
	});

	it('hides the drop overlay when the drag leaves the room', () => {
		startDragOverRoom();

		dragLeave(screen.getByRole('region', { name: 'Room' }), screen.getByRole('navigation', { name: 'Sidebar' }));

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('hides the drop overlay when the drag leaves the window', () => {
		startDragOverRoom();

		dragLeave(screen.getByRole('dialog'), null);

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});
});

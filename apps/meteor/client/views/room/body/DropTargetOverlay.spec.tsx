import { mockAppRoot } from '@rocket.chat/mock-providers';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import DropTargetOverlay from './DropTargetOverlay';

const fetchImage = async () => ({ blob: async () => new Blob(['image'], { type: 'image/png' }) });

describe('DropTargetOverlay', () => {
	beforeAll(() => {
		Object.defineProperty(window, 'fetch', { value: fetchImage, configurable: true });
	});

	afterAll(() => {
		Reflect.deleteProperty(window, 'fetch');
	});

	it('queues only the dropped file when an image is dragged from another page', async () => {
		const onFileDrop = jest.fn();
		const image = new File(['image'], 'image.png', { type: 'image/png' });
		render(<DropTargetOverlay enabled onFileDrop={onFileDrop} />, { wrapper: mockAppRoot().build() });

		fireEvent.drop(screen.getByRole('dialog'), {
			dataTransfer: {
				files: [image],
				types: ['Files', 'text/uri-list', 'text/html'],
				getData: () => '<img src="https://example.com/image.png">',
			},
		});

		await waitFor(() => expect(onFileDrop).toHaveBeenCalled());
		expect(onFileDrop).toHaveBeenCalledWith([image]);
	});

	it('queues the image of the markup when the drag from another page carries no file', async () => {
		const onFileDrop = jest.fn();
		render(<DropTargetOverlay enabled onFileDrop={onFileDrop} />, { wrapper: mockAppRoot().build() });

		fireEvent.drop(screen.getByRole('dialog'), {
			dataTransfer: {
				files: [],
				types: ['text/uri-list', 'text/html'],
				getData: () => '<img src="https://example.com/image.png">',
			},
		});

		await waitFor(() => expect(onFileDrop).toHaveBeenCalled());
		expect(onFileDrop).toHaveBeenCalledWith([
			expect.objectContaining({ name: expect.stringMatching(/^File - .+\.png$/), type: 'image/png' }),
		]);
	});
});

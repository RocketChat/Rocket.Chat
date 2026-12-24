import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import ImageAttachment from './ImageAttachment';

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useMediaUrl: () => (url: string) => url,
}));

jest.mock('../structure/AttachmentImage', () => ({
	__esModule: true,
	default: ({ previewUrl }: { previewUrl?: string }) => <span data-testid='preview-url'>{previewUrl ?? 'none'}</span>,
}));

describe('ImageAttachment', () => {
	it('passes the blurred preview as a data URL when the attachment has one', () => {
		render(<ImageAttachment image_url='/file-upload/cat.png' image_preview='AAAA' title='cat.png' />, {
			wrapper: mockAppRoot().build(),
		});

		expect(screen.getByTestId('preview-url')).toHaveTextContent('data:image/png;base64,AAAA');
	});

	it('passes no preview when the attachment has none', () => {
		render(<ImageAttachment image_url='/file-upload/cat.png' title='cat.png' />, {
			wrapper: mockAppRoot().build(),
		});

		expect(screen.getByTestId('preview-url')).toHaveTextContent('none');
	});
});

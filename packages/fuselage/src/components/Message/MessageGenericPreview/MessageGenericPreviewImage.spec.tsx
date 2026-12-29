import { screen } from '@testing-library/react';

import { render } from '../../../testing.js';
import MessageGenericPreviewImage from './MessageGenericPreviewImage.js';

describe('MessageGenericPreviewImage', () => {
	it('should render image', () => {
		render(<MessageGenericPreviewImage url='test.jpg' />);
		const previewImage = screen.getByRole('presentation');

		expect(previewImage).toBeInTheDocument();
		expect(previewImage).toHaveAttribute('src', 'test.jpg');
	});
});

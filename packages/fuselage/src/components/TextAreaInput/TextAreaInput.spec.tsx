import { screen } from '@testing-library/react';

import { render } from '../../testing.js';
import TextAreaInput from './TextAreaInput.js';

describe('[TextAreaInput]', () => {
	it('renders a textarea', () => {
		render(<TextAreaInput />);

		expect(screen.getByRole('textbox')).toBeInstanceOf(HTMLTextAreaElement);
	});
});

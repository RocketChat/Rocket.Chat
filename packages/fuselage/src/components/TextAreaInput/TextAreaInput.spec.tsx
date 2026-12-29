import { screen } from '@testing-library/react';

import { render } from '../../testing';
import TextAreaInput from './TextAreaInput';

describe('[TextAreaInput]', () => {
	it('renders a textarea', () => {
		render(<TextAreaInput />);

		expect(screen.getByRole('textbox')).toBeInstanceOf(HTMLTextAreaElement);
	});
});

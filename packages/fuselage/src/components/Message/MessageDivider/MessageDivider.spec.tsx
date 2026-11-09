import { screen } from '@testing-library/react';

import { render } from '../../../testing.js';
import { MessageDivider } from './index.js';

it('renders without crashing', () => {
	render(<MessageDivider />);
	expect(screen.getByRole('separator')).toHaveClass('rcx-message-divider');
});

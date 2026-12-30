import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { withResizeObserverMock } from '../../../mocks/withResizeObserverMock';
import { render } from '../../testing';
import Banner from './Banner';

withResizeObserverMock();

describe('[Banner Component]', () => {
	it('renders without crashing', () => {
		render(<Banner />);
		expect(screen.getByRole('banner')).toHaveClass('rcx-banner');
	});

	it('renders with link', () => {
		render(<Banner link='https://rocket.chat' linkText='More info' />);
		expect(
			screen.getByRole('link', {
				name: /more info/i,
			}),
		).toBeInTheDocument();
	});

	it('closes without running its action when Enter or Space is pressed on the close button', async () => {
		const onAction = jest.fn();
		const onClose = jest.fn();
		render(<Banner title='Title' closeable onAction={onAction} onClose={onClose} />);

		await userEvent.tab();
		await userEvent.tab();
		expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard(' ');

		expect(onClose).toHaveBeenCalledTimes(2);
		expect(onAction).not.toHaveBeenCalled();
	});
});

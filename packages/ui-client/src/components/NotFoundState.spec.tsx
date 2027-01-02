import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterContextMock } from '@rocket.chat/mock-providers';

import NotFoundState from './NotFoundState';

const navigate = jest.fn();

const renderComponent = () =>
	render(
		<RouterContextMock navigate={navigate}>
			<NotFoundState title='Not Found' subtitle='Page not found' />
		</RouterContextMock>,
	);

describe('NotFoundState', () => {
	beforeEach(() => {
		navigate.mockClear();
	});

	it('should focus Back button first and Homepage button second on Tab', async () => {
		renderComponent();

		const backButton = screen.getByRole('button', { name: 'Back' });
		const homeButton = screen.getByRole('button', { name: 'Homepage' });

		await userEvent.tab();
		expect(backButton).toHaveFocus();

		await userEvent.tab();
		expect(homeButton).toHaveFocus();
	});

	it('should navigate back when history length is greater than 1', async () => {
		jest.spyOn(window.history, 'length', 'get').mockReturnValue(2);
		renderComponent();

		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		expect(navigate).toHaveBeenCalledWith(-1);
	});

	it('should navigate to /home when history length is 1 or less', async () => {
		jest.spyOn(window.history, 'length', 'get').mockReturnValue(1);
		renderComponent();

		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		expect(navigate).toHaveBeenCalledWith('/home');
	});
});


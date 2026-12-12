import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Tabs from './Tabs';
import TabsItem from './TabsItem';
import { render } from '../../testing';

describe('[Tabs Component]', () => {
	it('renders without crashing', () => {
		render(<Tabs />);

		expect(screen.getByRole('tablist')).toBeInTheDocument();
	});

	it('renders a disabled tab as a disabled button', () => {
		render(
			<Tabs>
				<TabsItem disabled>Tab</TabsItem>
			</Tabs>,
		);

		expect(screen.getByRole('tab')).toBeDisabled();
	});

	it('renders a tab as a non-submit button', () => {
		render(
			<Tabs>
				<TabsItem>Tab</TabsItem>
			</Tabs>,
		);

		expect(screen.getByRole('tab')).toHaveAttribute('type', 'button');
	});

	it('does not submit the form it is in when clicked', async () => {
		const onSubmit = jest.fn((e: { preventDefault: () => void }) => e.preventDefault());
		const onClick = jest.fn();

		render(
			<form onSubmit={onSubmit}>
				<Tabs>
					<TabsItem onClick={onClick}>Tab</TabsItem>
				</Tabs>
			</form>,
		);

		await userEvent.click(screen.getByRole('tab'));

		expect(onClick).toHaveBeenCalledTimes(1);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('lets the caller make a tab submit the form', () => {
		render(
			<Tabs>
				<TabsItem type='submit'>Tab</TabsItem>
			</Tabs>,
		);

		expect(screen.getByRole('tab')).toHaveAttribute('type', 'submit');
	});
});

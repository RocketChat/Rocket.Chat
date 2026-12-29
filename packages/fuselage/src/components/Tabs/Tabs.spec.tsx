import { screen } from '@testing-library/react';

import { render } from '../../testing';
import Tabs from './Tabs';
import TabsItem from './TabsItem';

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
});

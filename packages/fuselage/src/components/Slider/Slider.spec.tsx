import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import Slider from './Slider.js';
import * as stories from './Slider.stories.js';
import { render } from '../../testing.js';

const { Default, WithLabel, MultiThumb, WithDefaultValue } = composeStories(stories);

describe('[Slider Component]', () => {
	it('renders without crashing', () => {
		render(<Default />);

		expect(screen.getByRole('slider')).toHaveAttribute('max', '500');
	});

	it('should display the label when passed', () => {
		render(<WithLabel />);
		const label = screen.queryByText('Range');
		expect(label).toBeInTheDocument();
		expect(label?.textContent).toBe('Range');
	});

	it('should output the defaultValue when passed', () => {
		render(<WithDefaultValue />);
		const output = screen.queryByTestId('slider-output');
		expect(output?.textContent).toBe('25');
	});

	it('should have two thumbs when multiThumb prop is true', () => {
		render(<MultiThumb />);
		const thumbs = screen.queryAllByRole('slider');
		expect(thumbs.length).toBe(2);
	});

	it("should update Thumb's position when Thumb is clicked and dragged", async () => {
		render(<Default />);

		const slider = screen.getByRole<HTMLFormElement>('slider');

		await userEvent.tab();
		await userEvent.keyboard('{ArrowRight}');
		await userEvent.keyboard('{ArrowRight}');
		await userEvent.keyboard('{ArrowRight}');
		await userEvent.keyboard('{ArrowRight}');

		expect(slider.value).toBe('4');
	});
});

describe('[Slider root props]', () => {
	it('merges className on the root', () => {
		render(<Slider aria-label='Volume' className='custom' />);

		const root = screen.getByRole('group');
		expect(root).toHaveClass('rcx-slider', 'custom');
	});

	it('renders the testID on the root', () => {
		render(<Slider aria-label='Volume' testID='volume' />);

		expect(screen.getByTestId('volume')).toBe(screen.getByRole('group'));
	});
});

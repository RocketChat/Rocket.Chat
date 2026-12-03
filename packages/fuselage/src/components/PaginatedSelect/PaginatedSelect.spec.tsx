import { screen, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { VirtuosoMockContext } from 'react-virtuoso';

import { PaginatedSelect } from './PaginatedSelect';

describe('[PaginatedSelect Component]', () => {
	test('should render placeholder when provided', () => {
		const placeholder = 'Select an option...';
		const defaultProps = {
			filter: '',
			setFilter: jest.fn(),
			onChange: jest.fn(),
			options: [{ value: 'item1', label: `Item #1` }],
		};

		render(<PaginatedSelect {...defaultProps} placeholder={placeholder} />);

		expect(screen.getByText(placeholder)).toBeVisible();
	});

	test('should attach caller ref to the focusable control and keep the dropdown anchored to the container', async () => {
		const ref = createRef<HTMLInputElement>();

		render(
			<PaginatedSelect
				ref={ref}
				data-testid='root'
				placeholder='Select an option...'
				onChange={jest.fn()}
				options={[{ value: 'item1', label: 'Item #1' }]}
			/>,
			{
				wrapper: ({ children }) => (
					<VirtuosoMockContext.Provider value={{ viewportHeight: 300, itemHeight: 30 }}>{children}</VirtuosoMockContext.Provider>
				),
			},
		);

		const root = screen.getByTestId('root');
		const control = screen.getByRole('button');
		expect(ref.current).toBe(control);

		Object.defineProperty(root, 'offsetWidth', { value: 240 });
		await userEvent.click(control);

		const listbox = await screen.findByRole('listbox');
		expect(listbox.style.width).toBe('240px');
	});
});

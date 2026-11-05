import { MockedServerContext } from '@rocket.chat/mock-providers';
import type * as UiKit from '@rocket.chat/ui-kit';
import { BlockContext } from '@rocket.chat/ui-kit';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { UiKitContext } from '../contexts/UiKitContext.js';
import { messageParser } from '../surfaces/index.js';
import LinearScaleElement from './LinearScaleElement.js';

const renderLinearScale = (range: Pick<UiKit.LinearScaleElement, 'minValue' | 'maxValue'>) => {
	const block: UiKit.LinearScaleElement = {
		type: 'linear_scale',
		appId: 'test',
		blockId: 'test',
		actionId: 'test',
		...range,
	};

	render(
		<MockedServerContext>
			<LinearScaleElement index={0} block={block} context={BlockContext.ACTION} surfaceRenderer={messageParser} />
		</MockedServerContext>,
	);
};

it('renders one button per point of the range', () => {
	renderLinearScale({ minValue: 1, maxValue: 5 });

	expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['1', '2', '3', '4', '5']);
});

it('renders the default range when none is given', () => {
	renderLinearScale({});

	expect(screen.getAllByRole('button')).toHaveLength(11);
});

it('limits the number of points it renders', () => {
	renderLinearScale({ minValue: 0, maxValue: 4294967295 });

	expect(screen.getAllByRole('button')).toHaveLength(100);
});

it('renders no points when the range is not numeric', () => {
	renderLinearScale({ maxValue: 'x' as unknown as number });

	expect(screen.queryAllByRole('button')).toHaveLength(0);
});

describe('selecting a point', () => {
	const renderSelectable = () => {
		const action = jest.fn();
		const block: UiKit.LinearScaleElement = {
			type: 'linear_scale',
			appId: 'test',
			blockId: 'test',
			actionId: 'test',
			minValue: 1,
			maxValue: 5,
			dispatchActionConfig: ['on_item_selected'],
		};

		render(
			<MockedServerContext>
				<UiKitContext.Provider value={{ action, values: {} }}>
					<LinearScaleElement index={0} block={block} context={BlockContext.FORM} surfaceRenderer={messageParser} />
				</UiKitContext.Provider>
			</MockedServerContext>,
		);

		return { action };
	};

	it('dispatches and highlights the point when the user clicks its label', async () => {
		const { action } = renderSelectable();

		await userEvent.click(screen.getByText('3'));

		await waitFor(() => expect(action).toHaveBeenCalledWith(expect.objectContaining({ value: '3' }), expect.anything()));
		expect(screen.getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'true');
	});

	it('dispatches and highlights the point when the user clicks the button itself', async () => {
		const { action } = renderSelectable();

		await userEvent.click(screen.getByRole('button', { name: '4' }));

		await waitFor(() => expect(action).toHaveBeenCalledWith(expect.objectContaining({ value: '4' }), expect.anything()));
		expect(screen.getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true');
	});
});

it('shows the selected point as selected while the field has an error', () => {
	const block: UiKit.LinearScaleElement = {
		type: 'linear_scale',
		appId: 'test',
		blockId: 'test',
		actionId: 'test',
		minValue: 1,
		maxValue: 5,
	};

	render(
		<MockedServerContext>
			<UiKitContext.Provider value={{ action: jest.fn(), values: { test: { value: '3' } }, errors: { test: 'Required' } }}>
				<LinearScaleElement index={0} block={block} context={BlockContext.FORM} surfaceRenderer={messageParser} />
			</UiKitContext.Provider>
		</MockedServerContext>,
	);

	expect(screen.getByRole('button', { name: '3' })).toHaveClass('rcx-button--primary');
	expect(screen.getByRole('button', { name: '2' })).toHaveClass('rcx-button--danger');
});

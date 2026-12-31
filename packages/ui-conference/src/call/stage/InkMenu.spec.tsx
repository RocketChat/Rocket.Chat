import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import type { ScreenInk } from '../context.js';
import { ScreenInkProvider } from '../context.js';
import type { InkPen } from '../lib/ink.js';
import InkMenu from './InkMenu.js';

const onPenChange = jest.fn();
const ink: ScreenInk = { shapes: {}, draw: jest.fn(), erase: jest.fn(), clear: jest.fn() };

const openMenu = async (pen: InkPen) => {
	render(
		<ScreenInkProvider value={ink}>
			<InkMenu pen={pen} onPenChange={onPenChange} />
		</ScreenInkProvider>,
		{ wrapper: mockAppRoot().build() },
	);
	await userEvent.click(screen.getByRole('button', { name: 'Annotate_your_screen' }));
};

beforeEach(() => jest.clearAllMocks());

it('picks up the tool chosen, in the colour already held', async () => {
	await openMenu({ tool: null, color: 'blue' });

	await userEvent.click(screen.getByRole('menuitem', { name: 'Annotation_tool_arrow' }));

	expect(onPenChange).toHaveBeenCalledWith({ tool: 'arrow', color: 'blue' });
});

it('keeps the tool held when a colour is chosen', async () => {
	await openMenu({ tool: 'circle', color: 'red' });

	await userEvent.click(screen.getByRole('menuitem', { name: 'Annotation_color_yellow' }));

	expect(onPenChange).toHaveBeenCalledWith({ tool: 'circle', color: 'yellow' });
});

// A colour has no use to an eraser or to an empty hand, so choosing one is taken as wanting to draw with it.
it.each([null, 'eraser'] as const)('picks up the pen when a colour is chosen while holding %s', async (tool) => {
	await openMenu({ tool, color: 'red' });

	await userEvent.click(screen.getByRole('menuitem', { name: 'Annotation_color_blue' }));

	expect(onPenChange).toHaveBeenCalledWith({ tool: 'pen', color: 'blue' });
});

it('clears the drawing without putting the tool down', async () => {
	await openMenu({ tool: 'pen', color: 'red' });

	await userEvent.click(screen.getByRole('menuitem', { name: 'Annotation_clear_all' }));

	expect(ink.clear).toHaveBeenCalledTimes(1);
	expect(onPenChange).not.toHaveBeenCalled();
});

it('offers to stop annotating only while a tool is held', async () => {
	await openMenu({ tool: null, color: 'red' });

	expect(screen.queryByRole('menuitem', { name: 'Stop_annotating' })).not.toBeInTheDocument();
});

it('puts the tool down and clears the drawing on stop, keeping the colour for the next time', async () => {
	await openMenu({ tool: 'pen', color: 'yellow' });

	await userEvent.click(screen.getByRole('menuitem', { name: 'Stop_annotating' }));

	expect(ink.clear).toHaveBeenCalledTimes(1);
	expect(onPenChange).toHaveBeenCalledWith({ tool: null, color: 'yellow' });
});

import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import BackgroundEffectPicker from './BackgroundEffectPicker.js';
import type { BackgroundEffectSelection } from '../devices/BackgroundEffectContext.js';
import { BACKGROUND_EFFECTS_UNAVAILABLE, BackgroundEffectProvider } from '../devices/BackgroundEffectContext.js';
import { fakeImages } from '../fixtures/backgroundFixtures.js';

const renderPicker = (selection: Partial<BackgroundEffectSelection>) =>
	render(
		<BackgroundEffectProvider
			value={{ ...BACKGROUND_EFFECTS_UNAVAILABLE, supported: true, images: fakeImages, imageLimit: 5, ...selection }}
		>
			<BackgroundEffectPicker />
		</BackgroundEffectProvider>,
		{ wrapper: mockAppRoot().build() },
	);

const focusFirstRemoveButton = () => act(() => screen.getAllByRole('button', { name: 'Remove_background_image' })[0].focus());

it('removes a picture from the keyboard without choosing it', async () => {
	const select = jest.fn();
	const removeImage = jest.fn();
	renderPicker({ select, removeImage });

	focusFirstRemoveButton();
	await userEvent.keyboard('{Enter}');

	expect(removeImage).toHaveBeenCalledWith(fakeImages[0].id);
	expect(select).not.toHaveBeenCalled();
});

// What closes the dialog around the picker listens on the window.
it('lets Escape out of a remove button', async () => {
	const onKeyDown = jest.fn();
	window.addEventListener('keydown', onKeyDown);
	renderPicker({});

	focusFirstRemoveButton();
	await userEvent.keyboard('{Escape}');
	window.removeEventListener('keydown', onKeyDown);

	expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }));
});

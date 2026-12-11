import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';

import ScreenAudioToggle from './ScreenAudioToggle.js';
import type { CallActions } from './context.js';
import { CallActionsProvider, CallStateProvider } from './context.js';
import { buildCallState } from '../fixtures/callFixtures.js';

const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
	lng: 'en',
	resources: { en: { translation: { Mute_screen_audio: 'Mute screen audio', Unmute_screen_audio: 'Unmute screen audio' } } },
	initAsync: false,
});

const toggleScreenAudio = jest.fn();

const renderToggle = (screenAudioMuted?: boolean) =>
	render(
		<I18nextProvider i18n={i18n}>
			<CallStateProvider value={buildCallState({ self: { screenSharing: true, screenAudioMuted } })}>
				<CallActionsProvider value={{ toggleScreenAudio } as Partial<CallActions> as CallActions}>
					<ScreenAudioToggle />
				</CallActionsProvider>
			</CallStateProvider>
		</I18nextProvider>,
	);

// Audio cannot be added to a share once the browser's picker has closed, so there is nothing to offer.
it('is absent while the shared screen carries no audio', () => {
	renderToggle(undefined);

	expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('mutes the audio of the shared screen', async () => {
	renderToggle(false);

	const button = screen.getByRole('button', { name: 'Mute screen audio' });
	expect(button).toHaveAttribute('aria-pressed', 'false');
	expect(button).toHaveAttribute('title', 'Mute screen audio');

	await userEvent.click(button);
	expect(toggleScreenAudio).toHaveBeenCalledTimes(1);
});

it('says a press unmutes while the audio is muted', () => {
	renderToggle(true);

	const button = screen.getByRole('button', { name: 'Mute screen audio' });
	expect(button).toHaveAttribute('aria-pressed', 'true');
	expect(button).toHaveAttribute('title', 'Unmute screen audio');
});

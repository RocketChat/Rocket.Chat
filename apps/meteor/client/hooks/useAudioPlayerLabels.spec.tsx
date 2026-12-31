import { AudioPlayerControls } from '@rocket.chat/fuselage';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';

import UrlAudioPreview from '../components/message/content/urlPreviews/UrlAudioPreview';
import { useAudioPlayerLabels } from './useAudioPlayerLabels';

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		Play: 'Reproduzir',
		Pause: 'Pausar',
		Loading: 'Carregando',
		Retry: 'Tentar de novo',
		Playback_speed: 'Velocidade',
		Audio_playback_position: 'Posição do áudio',
		Audio_could_not_be_loaded: 'Falha no áudio',
	})
	.build();

const Controls = (props: Partial<ComponentProps<typeof AudioPlayerControls>>) => (
	<AudioPlayerControls
		isPlaying={false}
		currentTime={0}
		durationTime={10}
		playbackSpeed={1}
		onTogglePlay={jest.fn()}
		onSeek={jest.fn()}
		onChangePlaybackSpeed={jest.fn()}
		{...useAudioPlayerLabels()}
		{...props}
	/>
);

describe('useAudioPlayerLabels', () => {
	it('translates the controls', () => {
		const { rerender } = render(<Controls />, { wrapper: appRoot });
		expect(screen.getByRole('button', { name: 'Reproduzir' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Velocidade' })).toBeInTheDocument();
		expect(screen.getByRole('slider', { name: 'Posição do áudio' })).toBeInTheDocument();

		rerender(<Controls isPlaying />);
		expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
	});

	it('translates the loading state', () => {
		render(<Controls loading />, { wrapper: appRoot });
		expect(screen.getByRole('button', { name: 'Carregando' })).toBeInTheDocument();
	});

	it('translates the error state', () => {
		render(<Controls error onRetry={jest.fn()} />, { wrapper: appRoot });
		expect(screen.getByRole('alert')).toHaveTextContent('Falha no áudio');
		expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
	});

	it('reaches the preview of an audio link', () => {
		render(<UrlAudioPreview url='https://example.com/a.mp3' />, { wrapper: appRoot });
		expect(screen.getByRole('button', { name: 'Reproduzir' })).toBeInTheDocument();
	});
});

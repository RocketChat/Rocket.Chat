import type { AudioPlayerControls } from '@rocket.chat/fuselage';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import AudioAttachment from './AudioAttachment';

const mockPlay = jest.fn();
const mockSeek = jest.fn();
const mockClose = jest.fn();
let mockActiveTrackId: string | null = null;

jest.mock('../../../../../providers/MediaPlayerProvider', () => ({
	useMediaPlayer: () => ({
		play: mockPlay,
		toggle: jest.fn(),
		seek: mockSeek,
		cyclePlaybackRate: jest.fn(),
		close: mockClose,
		activeTrackId: mockActiveTrackId,
		playing: false,
		currentTime: 5,
		duration: 60,
		playbackRate: 1,
	}),
}));

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useMediaUrl: () => (url: string) => url,
}));

jest.mock('@rocket.chat/fuselage', () => ({
	...jest.requireActual('@rocket.chat/fuselage'),
	AudioPlayerControls: ({
		currentTime,
		onSeek,
		onTogglePlay,
	}: Pick<ComponentProps<typeof AudioPlayerControls>, 'currentTime' | 'onSeek' | 'onTogglePlay'>) => (
		<div>
			<span data-testid='position'>{currentTime}</span>
			<button onClick={() => onSeek(42)}>seek</button>
			<button onClick={onTogglePlay}>toggle</button>
		</div>
	),
}));

describe('AudioAttachment seeking while inactive', () => {
	it('keeps the position local, without touching the shared player, until play is pressed', async () => {
		render(
			<AudioAttachment audio_url='/file-upload/a.mp3' audio_type='audio/mpeg' audio_size={1} title='a.mp3' source={{ mid: 'mid-b' }} />,
			{
				wrapper: mockAppRoot().build(),
			},
		);

		await userEvent.click(screen.getByText('seek'));

		expect(screen.getByTestId('position')).toHaveTextContent('42');
		expect(mockPlay).not.toHaveBeenCalled();
		expect(mockSeek).not.toHaveBeenCalled();

		await userEvent.click(screen.getByText('toggle'));

		expect(mockPlay).toHaveBeenCalledWith(expect.objectContaining({ id: 'mid-b:/file-upload/a.mp3' }), 42);
	});
});

it.each([
	['blob:local', 1],
	['/file-upload/a.mp3', 0],
])('ends the playback of %s with its message: %i', (url, times) => {
	mockActiveTrackId = `mid:${url}`;
	const { unmount } = render(<AudioAttachment audio_url={url} audio_type='audio/mpeg' title='a.mp3' source={{ mid: 'mid' }} />, {
		wrapper: mockAppRoot().build(),
	});
	expect(mockClose).not.toHaveBeenCalled();
	unmount();
	expect(mockClose).toHaveBeenCalledTimes(times);
	mockClose.mockClear();
	mockActiveTrackId = null;
});

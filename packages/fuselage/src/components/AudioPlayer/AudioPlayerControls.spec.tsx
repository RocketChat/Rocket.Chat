import { composeStories } from '@storybook/react';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from 'react-aria';

import * as stories from './AudioPlayerControls.stories';
import { render } from '../../testing';

const { Idle, Playing, LongDuration, Loading, LoadError, WithDownload, Waveform } = composeStories(stories);

describe('[AudioPlayerControls Component]', () => {
	it('shows elapsed and total time while idle', () => {
		render(<Idle />);
		expect(screen.getByText('0:00 / 2:15')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
	});

	it('toggles playback and cycles the speed', async () => {
		const onTogglePlay = jest.fn();
		const onChangePlaybackSpeed = jest.fn();
		render(<Idle onTogglePlay={onTogglePlay} onChangePlaybackSpeed={onChangePlaybackSpeed} />);
		await userEvent.click(screen.getByRole('button', { name: 'Play' }));
		await userEvent.click(screen.getByRole('button', { name: 'Change Playback Speed' }));
		expect(onTogglePlay).toHaveBeenCalledTimes(1);
		expect(onChangePlaybackSpeed).toHaveBeenCalledTimes(1);
	});

	it('offers a download link only when asked to', () => {
		const { unmount } = render(<Idle />);
		expect(screen.queryByRole('link', { name: 'Download Audio File' })).not.toBeInTheDocument();
		unmount();
		render(<WithDownload downloadHref='/file.mp3' />);
		expect(screen.getByRole('link', { name: 'Download Audio File' })).toHaveAttribute('href', '/file.mp3');
	});

	it('shows elapsed and total time while playing', () => {
		render(<Playing />);
		expect(screen.getByText('0:42 / 2:15')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
	});

	it('shows a placeholder until the duration is known', () => {
		render(<Idle durationTime={0} />);
		expect(screen.getByText('-:-- / -:--')).toBeInTheDocument();
	});

	it('adds hours past one hour', () => {
		render(<LongDuration />);
		expect(screen.getByText('1:02:05 / 1:30:00')).toBeInTheDocument();
	});

	it('disables play while loading', () => {
		render(<Loading />);
		expect(screen.getByRole('button', { name: 'Loading' })).toBeDisabled();
		expect(screen.getByText('-:-- / -:--')).toBeInTheDocument();
	});

	it('keeps pause available while playback buffers', async () => {
		const onTogglePlay = jest.fn();
		render(<Loading isPlaying onTogglePlay={onTogglePlay} />);
		await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
		expect(onTogglePlay).toHaveBeenCalledTimes(1);
	});

	it('replaces the controls with an error and a retry action', async () => {
		const onRetry = jest.fn();
		render(<LoadError onRetry={onRetry} />);
		expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load audio");
		expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it('seeks from the waveform', () => {
		const onSeek = jest.fn();
		render(<Waveform onSeek={onSeek} />);
		const range = screen.getByRole('slider', { name: 'Audio Playback Range' });
		expect(range).toHaveValue('9');
		expect(range).toHaveAttribute('aria-valuetext', '0:09');
		// oxlint-disable-next-line testing-library/prefer-user-event -- user-event cannot move a range input
		fireEvent.change(range, { target: { value: '18' } });
		expect(onSeek).toHaveBeenCalledWith(18);
	});

	it('seeks and exposes fractional progress on a sub-second waveform', () => {
		const onSeek = jest.fn();
		const waveformIn = (locale: string, time: number) => (
			<I18nProvider locale={locale}>
				<Waveform currentTime={time} durationTime={0.6} onSeek={onSeek} />
			</I18nProvider>
		);
		const { rerender } = render(waveformIn('en-US', 0));
		const range = screen.getByRole('slider', { name: 'Audio Playback Range' });
		expect(range).toHaveAttribute('step', 'any');
		expect(range).toHaveAttribute('aria-valuetext', '0 milliseconds');
		// oxlint-disable-next-line testing-library/prefer-user-event -- user-event cannot move a range input
		fireEvent.change(range, { target: { value: '0.3' } });
		expect(onSeek).toHaveBeenCalledWith(0.3);

		rerender(waveformIn('de-DE', 0.3));
		expect(range).toHaveValue('0.3');
		expect(range).toHaveAttribute('aria-valuetext', '300 Millisekunden');

		rerender(waveformIn('en-US', 0.8));
		expect(range).toHaveValue('0.6');
		expect(range).toHaveAttribute('aria-valuetext', '600 milliseconds');
	});

	it('moves by one percent with arrow keys and clamps the final step', async () => {
		const onSeek = jest.fn();
		const { rerender } = render(<Waveform currentTime={0} durationTime={0.6} onSeek={onSeek} />);
		const range = screen.getByRole('slider', { name: 'Audio Playback Range' });
		act(() => range.focus());
		await userEvent.keyboard('{ArrowRight}');
		expect(onSeek).toHaveBeenLastCalledWith(0.006);

		rerender(<Waveform currentTime={0.597} durationTime={0.6} onSeek={onSeek} />);
		await userEvent.keyboard('{ArrowUp}');
		expect(onSeek).toHaveBeenLastCalledWith(0.6);

		rerender(<Waveform currentTime={0.003} durationTime={0.6} onSeek={onSeek} />);
		await userEvent.keyboard('{ArrowLeft}');
		expect(onSeek).toHaveBeenLastCalledWith(0);
	});

	it('keeps stepping while the controlled time has not updated', async () => {
		const onSeek = jest.fn();
		const { rerender } = render(<Waveform currentTime={0} durationTime={0.6} onSeek={onSeek} />);
		const range = screen.getByRole('slider', { name: 'Audio Playback Range' });
		act(() => range.focus());
		await userEvent.keyboard('{ArrowRight>3/}');
		expect(onSeek).toHaveBeenCalledTimes(3);
		[0.006, 0.012, 0.018].forEach((time, index) => {
			expect(onSeek.mock.calls[index][0]).toBeCloseTo(time, 6);
		});

		rerender(<Waveform currentTime={0.3} durationTime={0.6} onSeek={onSeek} />);
		await userEvent.keyboard('{ArrowRight}');
		expect(onSeek.mock.lastCall?.[0]).toBeCloseTo(0.306, 6);

		// oxlint-disable-next-line testing-library/prefer-user-event -- user-event cannot move a range input
		fireEvent.change(range, { target: { value: '0.15' } });
		expect(onSeek).toHaveBeenLastCalledWith(0.15);
		await userEvent.keyboard('{ArrowRight}');
		expect(onSeek.mock.lastCall?.[0]).toBeCloseTo(0.306, 6);
	});

	it.each([1, 24])('keeps native whole-second stepping for a %s-second waveform', async (durationTime) => {
		const onSeek = jest.fn();
		render(<Waveform currentTime={0} durationTime={durationTime} onSeek={onSeek} />);
		const range = screen.getByRole('slider', { name: 'Audio Playback Range' });
		expect(range).toHaveAttribute('step', '1');
		expect(range).toHaveAttribute('aria-valuetext', '0:00');
		act(() => range.focus());
		await userEvent.keyboard('{ArrowRight}');
		// jsdom does not implement the native arrow-key action; no custom seek should run.
		expect(onSeek).not.toHaveBeenCalled();
	});
});

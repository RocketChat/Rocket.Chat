import { useCallback, useMemo, useState } from 'react';
import { useNumberFormatter } from 'react-aria';

import WaveformBar from './WaveformBar';
import WaveformFocusRing from './WaveformFocusRing';
import WaveformInput from './WaveformInput';
import WaveformTrack from './WaveformTrack';
import { formatMediaTime } from '../../helpers/formatMediaTime';

const BAR_WIDTH = 3;
const MIN_BAR_GAP = 1;

const millisecondFormat = {
	style: 'unit',
	unit: 'millisecond',
	unitDisplay: 'long',
	maximumFractionDigits: 0,
} as const;

/**
 * Picks how many bars to draw and the whole-pixel gap between them, so every gap
 * is equal: as many bars as fit at the narrowest gap, spread as wide as `width` allows.
 */
export const layoutBars = (width: number, maxBars: number): { count: number; gap: number } => {
	const count = Math.max(1, Math.min(maxBars, Math.floor((width + MIN_BAR_GAP) / (BAR_WIDTH + MIN_BAR_GAP))));

	if (count < 2) {
		return { count, gap: MIN_BAR_GAP };
	}

	return { count, gap: Math.max(MIN_BAR_GAP, Math.floor((width - count * BAR_WIDTH) / (count - 1))) };
};

/** Merges neighbouring peaks, keeping the loudest, so the waveform fits in `count` bars. */
export const fitPeaks = (peaks: number[], count: number): number[] => {
	if (count >= peaks.length) {
		return peaks;
	}

	return Array.from({ length: count }, (_, index) => {
		const start = Math.floor((index * peaks.length) / count);
		const end = Math.floor(((index + 1) * peaks.length) / count);
		return Math.max(...peaks.slice(start, end));
	});
};

const useInlineSize = () => {
	const [inlineSize, setInlineSize] = useState<number>();

	const ref = useCallback((element: HTMLElement | null) => {
		if (!element) {
			return;
		}

		setInlineSize(element.clientWidth);
		const observer = new ResizeObserver(([entry]) => setInlineSize(Math.floor(entry.contentRect.width)));
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	return [ref, inlineSize] as const;
};

export type AudioWaveformProps = {
	/** Normalised peak per bar, from 0 to 1. */
	'peaks': number[];
	'value': number;
	'maxValue': number;
	'onChange': (value: number) => void;
	'aria-label'?: string;
};

/**
 * Seek control drawn as the audio's waveform. A transparent native range input
 * covers the bars, so pointer, keyboard and screen readers behave like a slider.
 */
const AudioWaveform = ({ peaks, value, maxValue, onChange, 'aria-label': ariaLabel }: AudioWaveformProps) => {
	const millisecondFormatter = useNumberFormatter(millisecondFormat);
	const [focusVisible, setFocusVisible] = useState(false);
	const progress = maxValue > 0 ? value / maxValue : 0;
	const isSubSecond = maxValue > 0 && maxValue < 1;
	const rangeValue = Math.min(value, maxValue || 0);
	const valueText =
		isSubSecond && Number.isFinite(rangeValue) ? millisecondFormatter.format(Math.max(0, rangeValue) * 1000) : formatMediaTime(value);

	const [ref, inlineSize] = useInlineSize();
	const { count, gap } = useMemo(
		() => (inlineSize === undefined ? { count: peaks.length, gap: MIN_BAR_GAP } : layoutBars(inlineSize, peaks.length)),
		[inlineSize, peaks.length],
	);
	const bars = useMemo(() => fitPeaks(peaks, count), [peaks, count]);

	return (
		<WaveformTrack ref={ref} gap={gap}>
			{bars.map((peak, index) => (
				<WaveformBar key={index} height={`${Math.max(peak, 0.12) * 100}%`} played={(index + 0.5) / bars.length <= progress} />
			))}
			{focusVisible && <WaveformFocusRing />}
			<WaveformInput
				max={maxValue || 0}
				value={rangeValue}
				aria-label={ariaLabel}
				aria-valuetext={valueText}
				onChange={onChange}
				onFocusVisibleChange={setFocusVisible}
			/>
		</WaveformTrack>
	);
};

export default AudioWaveform;

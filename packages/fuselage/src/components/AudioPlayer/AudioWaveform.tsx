import type { ChangeEvent, FocusEvent, KeyboardEvent } from 'react';
import { useCallback, useMemo, useState } from 'react';

import { formatMediaTime } from '../../helpers/formatMediaTime';
import { Box } from '../Box';

const BAR_WIDTH = 3;
const MIN_BAR_GAP = 1;

const millisecondFormatter = new Intl.NumberFormat(undefined, {
	style: 'unit',
	unit: 'millisecond',
	unitDisplay: 'long',
	maximumFractionDigits: 0,
});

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
	const [focusVisible, setFocusVisible] = useState(false);
	const progress = maxValue > 0 ? value / maxValue : 0;
	const isSubSecond = maxValue > 0 && maxValue < 1;
	const rangeValue = Math.min(value, maxValue || 0);
	const valueText =
		isSubSecond && Number.isFinite(rangeValue) ? millisecondFormatter.format(Math.max(0, rangeValue) * 1000) : formatMediaTime(value);

	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		const { key, currentTarget } = event;
		const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
		if (!isSubSecond || (!horizontal && key !== 'ArrowUp' && key !== 'ArrowDown') || event.altKey || event.ctrlKey || event.metaKey) {
			return;
		}

		// Keep pointer input unrestricted, but use the same arrow increment in every browser.
		const direction = key === 'ArrowUp' || key === 'ArrowRight' ? 1 : -1;
		const rtl = horizontal && getComputedStyle(currentTarget).direction === 'rtl';
		const current = currentTarget.valueAsNumber;
		const next = Math.min(maxValue, Math.max(0, current + ((rtl ? -direction : direction) * maxValue) / 100));
		event.preventDefault();
		if (next !== current) {
			onChange(next);
		}
	};
	const [ref, inlineSize] = useInlineSize();
	const { count, gap } = useMemo(
		() => (inlineSize === undefined ? { count: peaks.length, gap: MIN_BAR_GAP } : layoutBars(inlineSize, peaks.length)),
		[inlineSize, peaks.length],
	);
	const bars = useMemo(() => fitPeaks(peaks, count), [peaks, count]);

	return (
		<Box
			ref={ref}
			position='relative'
			display='flex'
			flexGrow={1}
			alignItems='center'
			justifyContent='center'
			gap={gap}
			minWidth={0}
			height='x28'
			overflow='hidden'
		>
			{bars.map((peak, index) => (
				<Box
					is='span'
					key={index}
					aria-hidden
					flexShrink={0}
					width={BAR_WIDTH}
					borderRadius='full'
					height={`${Math.max(peak, 0.12) * 100}%`}
					backgroundColor={(index + 0.5) / bars.length <= progress ? 'badge-background-level-2' : 'badge-background-level-1'}
				/>
			))}
			{focusVisible && <Box position='absolute' inset={0} borderRadius='medium' borderWidth='medium' borderColor='highlight' aria-hidden />}
			<Box
				is='input'
				type='range'
				position='absolute'
				inset={0}
				width='full'
				height='full'
				margin={0}
				opacity={0}
				min={0}
				max={maxValue || 0}
				step={isSubSecond ? 'any' : 1}
				value={rangeValue}
				aria-label={ariaLabel}
				aria-valuetext={valueText}
				onKeyDown={handleKeyDown}
				onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(Number(event.currentTarget.value))}
				onFocus={(event: FocusEvent<HTMLElement>) => setFocusVisible(event.currentTarget.matches(':focus-visible'))}
				onBlur={() => setFocusVisible(false)}
			/>
		</Box>
	);
};

export default AudioWaveform;

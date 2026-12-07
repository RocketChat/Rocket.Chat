import type { HTMLAttributes, RefAttributes } from 'react';

import { positionOf, SegmentContext, segmentsOf, segmentValue } from '../Button/SegmentContext';
import type { SegmentTone } from '../Button/SegmentContext';

export type SplitButtonProps = RefAttributes<HTMLDivElement> &
	HTMLAttributes<HTMLDivElement> & {
		danger?: boolean;
		warning?: boolean;
		success?: boolean;
		primary?: boolean;
	} & ({ 'aria-label': string } | { 'aria-labelledby': string });

/**
 * Fuses a menu trigger and its primary action into a single control, e.g. an
 * audio device menu next to a microphone toggle. The menu trigger is a
 * `SplitButtonTrigger`, rendered as a ghost segment wherever it sits.
 */
function SplitButton({ className, danger, warning, success, primary, children, ...props }: SplitButtonProps) {
	// The last tone set wins, as the last rule of the stylesheet did
	const tone: SegmentTone = (primary && 'primary') || (success && 'success') || (warning && 'warning') || (danger && 'danger') || 'default';
	const segments = segmentsOf(children);

	return (
		<div
			role='group'
			className={[
				'rcx-split-button',
				danger && 'rcx-split-button--danger',
				warning && 'rcx-split-button--warning',
				success && 'rcx-split-button--success',
				primary && 'rcx-split-button--primary',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...props}
		>
			{segments.map(({ key, node }, index) => (
				<SegmentContext.Provider key={key} value={segmentValue(positionOf(index, segments.length), tone, false)}>
					{node}
				</SegmentContext.Provider>
			))}
		</div>
	);
}

export default SplitButton;

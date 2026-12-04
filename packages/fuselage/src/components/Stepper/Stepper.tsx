import type { HTMLAttributes, RefAttributes } from 'react';
import { useCallback, useMemo, useState } from 'react';

import { StepperContext, type StepperSize } from './StepperContext';
import { positionOf, SegmentContext, segmentsOf, segmentValue } from '../Button/SegmentContext';

export type StepperProps = RefAttributes<HTMLDivElement> &
	HTMLAttributes<HTMLDivElement> & {
		/** The height of every segment. No size goes below 28px, so each button stays a comfortable touch target. */
		size?: StepperSize;
	} & ({ 'aria-label': string } | { 'aria-labelledby': string });

/**
 * Fuses the buttons that step a value back and forth with the value itself into a single control, e.g. zoom out,
 * the zoom level and zoom in. The buttons are `StepperButton`s and the value is a `StepperValue`.
 */
function Stepper({ size = 'large', className, children, ...props }: StepperProps) {
	const [valueId, setValueId] = useState<string>();

	const registerValue = useCallback((id: string) => {
		setValueId(id);
		return () => setValueId((current) => (current === id ? undefined : current));
	}, []);

	const context = useMemo(() => ({ size, valueId, registerValue }), [size, valueId, registerValue]);
	const segments = segmentsOf(children);

	return (
		<div role='group' className={['rcx-stepper', `rcx-stepper--${size}`, className].filter(Boolean).join(' ')} {...props}>
			<StepperContext.Provider value={context}>
				{segments.map(({ key, node }, index) => (
					<SegmentContext.Provider key={key} value={segmentValue(positionOf(index, segments.length), 'default', false)}>
						{node}
					</SegmentContext.Provider>
				))}
			</StepperContext.Provider>
		</div>
	);
}

export default Stepper;

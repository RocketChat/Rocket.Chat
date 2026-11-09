import type { AriaAttributes } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract.js';

export type SliderContract<T extends number | number[]> = CommonAttributes &
	AriaAttributes & {
		/**
		 * The display format of the value output.
		 */
		formatOptions?: Intl.NumberFormatOptions;
		/**
		 * The id of the slider input element, used to connect with an external label.
		 */
		id?: string;
		label?: string;
		showOutput?: boolean;
		/**
		 * Slider with multiple thumbs.
		 * @default false
		 */
		multiThumb?: T extends number[] ? true : false;
		step?: number;
		/**
		 * @default 0
		 */
		minValue?: number;
		/**
		 * @default 100
		 */
		maxValue?: number;
		orientation?: 'horizontal' | 'vertical';
		disabled?: boolean;
		defaultValue?: T;
	} & (
		| {
				value: T;
				onChange: (value: T) => void;
		  }
		| {
				value?: never;
				onChange?: never;
		  }
	);

import type { ReactNode } from 'react';

import type { ActionContract } from '../../types/Attributes.contract';

export type TagContract = ActionContract & {
	medium?: boolean;
	large?: boolean;
	/**
	 * The weight of the label, `bold` by default. `regular` lightens a `medium` or `large` tag, for a row of tags
	 * that would read too heavy in bold; the default size has no regular weight and stays bold.
	 */
	weight?: 'bold' | 'regular';
	/** Fully rounded shape. Use for interactive tags such as filters. */
	pill?: boolean;
	variant?: 'primary' | 'secondary' | 'danger' | 'warning' | 'secondary-danger' | 'secondary-warning' | 'secondary-info' | 'featured';
	/** Renders the disabled look. A span or a link still answers a press; a button is disabled. */
	disabled?: boolean;
	icon?: ReactNode;
	children?: ReactNode;
};

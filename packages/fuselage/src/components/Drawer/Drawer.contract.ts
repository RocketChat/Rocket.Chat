import type { AriaAttributes, ReactNode } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract';

type Labelled = Pick<AriaAttributes, 'aria-label' | 'aria-labelledby' | 'aria-describedby'>;

export type DrawerContract = CommonAttributes &
	Labelled & {
		children?: ReactNode;
		/** Whether the drawer is shown. It slides in from its edge when it opens and slides back out when it closes. */
		open: boolean;
		/** Called with `false` when an overlay drawer asks to close: on Escape, or a press on the backdrop. */
		onOpenChange?: (open: boolean) => void;
		/**
		 * `overlay` lays the drawer over the content as a modal dialog, with a backdrop, and keeps the focus inside it while
		 * it is open. The rest of the page is hidden from assistive technologies, except the controls whose `aria-controls`
		 * names the drawer's `id`, so the button that toggles it can close it. `inline` places it beside the content, which
		 * takes back its room as it closes.
		 */
		type?: 'overlay' | 'inline';
		/** The edge the drawer is attached to: the start or the end of the line, which follow the text direction. */
		position?: 'start' | 'end';
		/**
		 * The landmark an `inline` drawer is, such as `navigation`, for a label to name. An `overlay` drawer is always a
		 * `dialog`.
		 */
		role?: 'navigation' | 'complementary' | 'region';
	};

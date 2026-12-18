import type { ReactNode, Ref } from 'react';
import { useVisuallyHidden } from 'react-aria';

export type RouteTitleProps = {
	ref?: Ref<HTMLDivElement>;
	children: ReactNode;
};

/**
 * The current screen's title, hidden from sight, which takes focus on navigation so screen readers announce the new screen.
 */
const RouteTitle = ({ ref, children }: RouteTitleProps) => {
	const { visuallyHiddenProps } = useVisuallyHidden();

	return (
		<div tabIndex={-1} ref={ref} {...visuallyHiddenProps}>
			{children}
		</div>
	);
};

export default RouteTitle;

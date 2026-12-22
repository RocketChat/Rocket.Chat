import { useMediaQuery } from '@rocket.chat/fuselage-hooks';

/** The sidebar's width for the window: wider from 1600px, and wider still from 1920px. */
export const useSidebarWidth = () => {
	const wide = useMediaQuery('(min-width: 100em)');
	const wider = useMediaQuery('(min-width: 120em)');

	if (!wide) {
		return 'var(--sidebar-width)';
	}

	return wider ? 'var(--sidebar-lg-width)' : 'var(--sidebar-md-width)';
};

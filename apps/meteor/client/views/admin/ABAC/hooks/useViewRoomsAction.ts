import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useRouter } from '@rocket.chat/ui-contexts';

/** The ABAC rooms tab, filtered to the rooms that use an attribute. */
export const viewRoomsRoute = (key: string) => ({
	name: 'admin-ABAC' as const,
	params: {
		tab: 'rooms',
		context: '',
		id: '',
	},
	search: {
		searchTerm: key,
		type: 'attribute',
	},
});

export const useViewRoomsAction = () => {
	const router = useRouter();
	return useStableCallback((key: string) => router.navigate(viewRoomsRoute(key), { replace: true }));
};

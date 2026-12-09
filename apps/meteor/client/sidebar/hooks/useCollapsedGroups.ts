import { useLocalStorage } from '@rocket.chat/fuselage-hooks';
import { useCallback } from 'react';

export const useCollapsedGroups = () => {
	const [collapsedGroups, setCollapsedGroups] = useLocalStorage<string[]>('sidebarGroups', []);

	const handleClick = useCallback(
		(group: string) =>
			setCollapsedGroups((currentGroups) =>
				currentGroups.includes(group) ? currentGroups.filter((item) => item !== group) : [...currentGroups, group],
			),
		[setCollapsedGroups],
	);

	return { collapsedGroups, handleClick };
};

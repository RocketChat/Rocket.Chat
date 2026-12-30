import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';

type PersistCategoriesOptions = {
	onError?: (error: unknown) => void;
};

export const usePersistCategoriesMutation = ({ onError }: PersistCategoriesOptions = {}) => {
	const saveUserPreferences = useEndpoint('POST', '/v1/users.setPreferences');

	return useMutation({
		mutationFn: (categories: ISidebarCategory[]) => saveUserPreferences({ data: { sidebarCategories: categories } }),
		onError,
	});
};

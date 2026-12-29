import type { IMessage } from '@rocket.chat/core-typings';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useRouter } from '@rocket.chat/ui-contexts';

/**
 * Returns the function that jumps to a message of the open room by setting `msg` in the search of the location, or
 * clears the jump with `null`. The other search parameters stay.
 */
export const useJumpToMessage = () => {
	const router = useRouter();

	return useStableCallback((msg: IMessage['_id'] | null, context?: 'jumpToUnread') => {
		const { msg: _msg, jumpContext: _jumpContext, ...search } = router.getSearchParameters();

		router.navigate(
			{
				pathname: router.getLocationPathname(),
				search: msg ? { ...search, msg, ...(context && { jumpContext: context }) } : search,
			},
			{ replace: true },
		);
	});
};

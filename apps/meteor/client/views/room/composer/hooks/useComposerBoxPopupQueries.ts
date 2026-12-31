import { useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import { keepPreviousData, useQueries } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { slashCommands } from '../../../../lib/slashCommand';
import type { ComposerPopupOption } from '../../contexts/ComposerPopupContext';
import { useEnablePopupPreview } from './useEnablePopupPreview';

export const useComposerBoxPopupQueries = <T extends { _id: string; sort?: number }>(filter: unknown, popup?: ComposerPopupOption<T>) => {
	const [counter, setCounter] = useState(0);

	useEffect(() => {
		setCounter(0);
	}, [popup, filter]);

	const shouldPopupPreview = useEnablePopupPreview(filter, popup);

	const debouncedFilter = useDebouncedValue(filter, 300);
	const queryFilter = popup?.preview ? debouncedFilter : filter;
	const popupKey = popup && { ...popup, title: undefined };

	const enableQuery =
		!popup ||
		(popup.preview &&
			Boolean(slashCommands.commands[(queryFilter as any)?.cmd]) &&
			slashCommands.commands[(queryFilter as any)?.cmd].providesPreview) ||
		shouldPopupPreview;

	const queries = useQueries({
		queries: [
			{
				placeholderData: keepPreviousData,
				queryKey: ['message-popup', 'local', queryFilter, popupKey],
				queryFn: () => popup?.getItemsFromLocal?.(queryFilter) || [],
				enabled: enableQuery,
				staleTime: popup?.preview ? 30_000 : 0,
			},
			{
				placeholderData: keepPreviousData,
				queryKey: ['message-popup', 'server', filter, popupKey],
				queryFn: () => popup?.getItemsFromServer?.(filter) || [],
				enabled: counter > 0,
			},
		],
	});

	useEffect(() => {
		if (Array.isArray(queries[0].data) && queries[0].data.length < 5) {
			setCounter(1);
		}
	}, [queries]);

	return {
		queries,
		suspended: !enableQuery,
	};
};

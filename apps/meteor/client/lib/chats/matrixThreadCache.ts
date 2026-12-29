import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import type { InfiniteData } from '@tanstack/react-query';

import { queryClient } from '../queryClient';

type ThreadPage = { items: MatrixMessage[]; itemCount: number };

// A thread may be open on a page of history that isn't in the room timeline.
export function updateMatrixThreadCache(update: (message: MatrixMessage) => MatrixMessage) {
	for (const query of queryClient.getQueryCache().getAll()) {
		const {
			queryKey: key,
			state: { data },
		} = query;
		if (!data || key[0] !== 'rooms' || (key[2] !== 'threads' && key[2] !== 'thread-previews')) continue;
		if (key[2] === 'thread-previews' || key[4] === 'main-message') {
			const next = update(data as MatrixMessage);
			if (next !== data) query.setData(next);
			continue;
		}
		if (key[4] !== 'messages' && key.length !== 4) continue;
		const { pages } = data as InfiniteData<ThreadPage>;
		let changed: ThreadPage[] | undefined;
		for (const [index, page] of pages.entries()) {
			let items: MatrixMessage[] | undefined;
			for (const [offset, message] of page.items.entries()) {
				const next = update(message);
				if (next === message) continue;
				items ??= page.items.slice();
				items[offset] = next;
			}
			if (items) {
				changed ??= pages.slice();
				changed[index] = { ...page, items };
			}
		}
		if (changed) query.setData({ ...data, pages: changed });
	}
}

import type { IRoom } from '@rocket.chat/core-typings';
import { useE2EE, useEndpoint } from '@rocket.chat/ui-contexts';
import { useInfiniteQuery } from '@tanstack/react-query';

import { roomsQueryKeys } from '../../../../lib/queryKeys';

type UseImagesListOptions = {
	roomId: IRoom['_id'];
	startingFromId?: string;
	/** `older` lists the starting image and the ones before it, newest first; `newer` lists the ones after it, oldest first. */
	direction?: 'older' | 'newer';
};

export const useImagesList = ({ roomId, startingFromId, direction = 'older' }: UseImagesListOptions) => {
	const { decryptFile } = useE2EE();
	const getFiles = useEndpoint('GET', '/v1/rooms.images');

	const count = 5;

	return useInfiniteQuery({
		queryKey: roomsQueryKeys.images(roomId, { startingFromId, direction }),
		queryFn: async ({ pageParam: offset }) => {
			const { files, total } = await getFiles({
				roomId,
				startingFromId,
				direction,
				offset,
				count,
			});

			const items = files.map((file) => ({
				...file,
				uploadedAt: file.uploadedAt ? new Date(file.uploadedAt) : undefined,
				modifiedAt: file.modifiedAt ? new Date(file.modifiedAt) : undefined,
				expiresAt: file.expiresAt ? new Date(file.expiresAt) : undefined,
				_updatedAt: new Date(file._updatedAt),
			}));

			for (const file of items) {
				Object.assign(file, await decryptFile(file));
			}

			return {
				items,
				itemCount: total,
			};
		},
		initialPageParam: 0,
		getNextPageParam: (lastPage, _, lastOffset) => {
			const nextOffset = lastOffset + count;
			if (nextOffset >= lastPage.itemCount) return undefined;
			return nextOffset;
		},
		// Remove duplicates while preserving order
		select: ({ pages }) => Array.from(new Map(pages.flatMap((page) => page.items.map((item) => [item._id, item]))).values()),
	});
};

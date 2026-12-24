import type { IUpload } from '@rocket.chat/core-typings';
import { useE2EE, useUserRoom, useEndpoint } from '@rocket.chat/ui-contexts';
import { useInfiniteQuery } from '@tanstack/react-query';

import { roomsQueryKeys } from '../../../../../lib/queryKeys';
import { getConfig } from '../../../../../lib/utils/getConfig';

export const useFilesList = ({ rid, type, text }: { rid: Required<IUpload>['rid']; type: string; text: string }) => {
	const { decryptFile } = useE2EE();
	const room = useUserRoom(rid);

	const roomTypes = {
		c: '/v1/channels.files',
		l: '/v1/channels.files',
		v: '/v1/channels.files',
		d: '/v1/im.files',
		p: '/v1/groups.files',
	} as const;

	const getFiles = useEndpoint('GET', roomTypes[room?.t ?? 'c']);

	const count = parseInt(`${getConfig('discussionListSize', 10)}`, 10);

	return useInfiniteQuery({
		queryKey: roomsQueryKeys.files(rid, { type, text }),
		queryFn: async ({ pageParam: offset }) => {
			const { files, total } = await getFiles({
				roomId: rid,
				offset,
				count,
				sort: JSON.stringify({ uploadedAt: -1 }),
				...(text ? { name: text } : {}),
				...(type !== 'all' && {
					typeGroup: type,
				}),
				onlyConfirmed: true,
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
		select: ({ pages }) => ({
			filesItems: pages.flatMap((page) => page.items),
			total: pages.at(-1)?.itemCount,
		}),
	});
};

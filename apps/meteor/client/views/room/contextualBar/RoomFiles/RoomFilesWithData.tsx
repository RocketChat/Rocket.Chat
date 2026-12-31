import { useLocalStorage, useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import { useRoomToolbox } from '@rocket.chat/ui-contexts';
import type { ChangeEvent } from 'react';
import { useState, useCallback } from 'react';

import { useRoom } from '../../contexts/RoomContext';
import { useDeleteFile } from './hooks/useDeleteFile';
import { useFilesList } from './hooks/useFilesList';
import RoomFiles from './RoomFiles';

const RoomFilesWithData = () => {
	const room = useRoom();
	const { closeTab } = useRoomToolbox();
	const [text, setText] = useState('');
	const [type, setType] = useLocalStorage('file-list-type', 'all');

	const debouncedText = useDebouncedValue(text, 400);

	const { isPending, error, isSuccess, data, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = useFilesList({
		rid: room._id,
		type,
		text: debouncedText,
	});

	const loadMoreItems = useCallback(() => {
		if (hasNextPage && !isFetchingNextPage) {
			void fetchNextPage();
		}
	}, [fetchNextPage, hasNextPage, isFetchingNextPage]);

	const handleTextChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
		setText(event.currentTarget.value);
	}, []);

	const handleDeleteFile = useDeleteFile(refetch);

	return (
		<RoomFiles
			rid={room._id}
			isPending={isPending}
			error={error}
			isSuccess={isSuccess}
			type={type}
			text={text}
			filesItems={data?.filesItems ?? []}
			loadMoreItems={loadMoreItems}
			setType={setType}
			setText={handleTextChange}
			total={data?.total ?? 0}
			onClickClose={closeTab}
			onClickDelete={handleDeleteFile}
		/>
	);
};

export default RoomFilesWithData;

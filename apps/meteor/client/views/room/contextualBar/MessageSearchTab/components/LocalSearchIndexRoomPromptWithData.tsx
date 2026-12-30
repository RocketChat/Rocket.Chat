import { useE2EESearchActions, useE2EESearchStatus, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import LocalSearchIndexRoomPrompt from './LocalSearchIndexRoomPrompt';

export type LocalSearchIndexRoomPromptWithDataProps = {
	rid: string;
};

/** The prompt to index the room, with the actions that the host offers. Nothing shows when no index can open on this computer. */
const LocalSearchIndexRoomPromptWithData = ({ rid }: LocalSearchIndexRoomPromptWithDataProps) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const { canIndexRoom, indexRoom: startIndexing, openSettings } = useE2EESearchActions();
	// No index can open on this computer, so indexing the room cannot start: the warning of the search says why.
	const unavailable = useE2EESearchStatus() === 'unavailable';

	// The desktop app refuses `indexRoom` without a user gesture, so the click handler calls it at once.
	const indexRoom = () =>
		void startIndexing(rid).then((added) => {
			if (!added) dispatchToastMessage({ type: 'error', message: t('E2E_Local_Search_Index_Room_Failed') });
		});

	if (unavailable) return null;

	return <LocalSearchIndexRoomPrompt canIndexRoom={canIndexRoom} onIndexRoom={indexRoom} onOpenSettings={openSettings} />;
};

export default LocalSearchIndexRoomPromptWithData;

import { Button, Callout, Tag, Text } from '@rocket.chat/fuselage';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { e2eSearchIndexSettings, startIndexingSearchRoom } from '../../../../../lib/e2ee/rocketchat.e2e';
import { getSearchIndexBackend } from '../../../../../lib/e2eeSearch/desktopSearchIndexBackend';
import { useLocalSearchIndexStatus } from '../hooks/useLocalSearchIndexBackend';
import LocalSearchIndexRoomPromptBody from '../layout/LocalSearchIndexRoomPromptBody';
import LocalSearchIndexStatusPanel from '../layout/LocalSearchIndexStatusPanel';

/** Shown in the search of an encrypted room that this device does not index. */
const LocalSearchIndexRoomPrompt = ({ rid }: { rid: string }) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	// An older desktop app cannot add a room from here: only its settings can.
	const canIndexRoom = !!getSearchIndexBackend()?.indexRoom;
	// No index can open on this computer, so indexing the room cannot start: the warning of the search says why.
	const unavailable = useLocalSearchIndexStatus() === 'unavailable';

	// The desktop app refuses `indexRoom` without a user gesture, so the click handler calls it at once.
	const indexRoom = () =>
		void startIndexingSearchRoom(rid).then((added) => {
			if (!added) dispatchToastMessage({ type: 'error', message: t('E2E_Local_Search_Index_Room_Failed') });
		});

	if (unavailable) return null;

	return (
		<LocalSearchIndexStatusPanel>
			<Callout type='info' title={t('E2E_Local_Search_Room_Not_Chosen_Title')} data-qa='local-search-room-prompt'>
				<LocalSearchIndexRoomPromptBody
					description={<Text is='p'>{t('E2E_Local_Search_Room_Not_Chosen_Description')}</Text>}
					actions={
						<>
							{canIndexRoom && (
								<Button size='small' variant='primary' onClick={indexRoom}>
									{t('E2E_Local_Search_Index_Room')}
								</Button>
							)}
							<Button size='small' variant='secondary' onClick={() => e2eSearchIndexSettings.openSettings()}>
								{t('E2E_Local_Search_Open_Settings')}
							</Button>
							<Tag variant='featured'>{t('Experimental')}</Tag>
						</>
					}
				/>
			</Callout>
		</LocalSearchIndexStatusPanel>
	);
};

export default LocalSearchIndexRoomPrompt;

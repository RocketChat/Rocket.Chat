import { Button, Callout, Tag, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import LocalSearchIndexRoomPromptBody from '../layout/LocalSearchIndexRoomPromptBody';
import LocalSearchIndexStatusPanel from '../layout/LocalSearchIndexStatusPanel';

export type LocalSearchIndexRoomPromptProps = {
	canIndexRoom: boolean;
	onIndexRoom: () => void;
	onOpenSettings: () => void;
};

/** Shown in the search of an encrypted room that this device does not index. */
const LocalSearchIndexRoomPrompt = ({ canIndexRoom, onIndexRoom, onOpenSettings }: LocalSearchIndexRoomPromptProps) => {
	const { t } = useTranslation();

	return (
		<LocalSearchIndexStatusPanel>
			<Callout
				type='info'
				title={
					<>
						{t('E2E_Local_Search_Room_Not_Chosen_Title')} <Tag variant='featured'>{t('Experimental')}</Tag>
					</>
				}
				data-qa='local-search-room-prompt'
			>
				<LocalSearchIndexRoomPromptBody
					description={<Text is='p'>{t('E2E_Local_Search_Room_Not_Chosen_Description')}</Text>}
					actions={
						<>
							{canIndexRoom && (
								<Button size='small' variant='primary' onClick={onIndexRoom}>
									{t('E2E_Local_Search_Index_Room')}
								</Button>
							)}
							<Button size='small' variant='secondary' onClick={onOpenSettings}>
								{t('E2E_Local_Search_Open_Settings')}
							</Button>
						</>
					}
				/>
			</Callout>
		</LocalSearchIndexStatusPanel>
	);
};

export default LocalSearchIndexRoomPrompt;

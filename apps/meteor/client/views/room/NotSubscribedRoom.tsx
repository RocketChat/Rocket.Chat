import type { IRoom } from '@rocket.chat/core-typings';
import { States, StatesAction, StatesActions, StatesIcon, StatesSubtitle, StatesTitle, Text } from '@rocket.chat/fuselage';
import { Trans, useTranslation } from 'react-i18next';

import { useJoinRoom } from './hooks/useJoinRoom';
import RoomLayout from './layout/RoomLayout';
import RoomStateFrame from './layout/RoomStateFrame';

export type NotSubscribedRoomProps = {
	rid: IRoom['_id'];
	reference: string;
	type: IRoom['t'];
};

const NotSubscribedRoom = ({ rid, reference, type }: NotSubscribedRoomProps) => {
	const { t } = useTranslation();
	const handleJoinClick = useJoinRoom();

	return (
		<RoomLayout
			body={
				<RoomStateFrame>
					<States>
						<StatesIcon name='add-user' />
						<StatesTitle>{t('Channel_not_joined')}</StatesTitle>
						<StatesSubtitle>
							<Trans
								i18nKey='Join_channel_to_view_history'
								values={{ channel: reference }}
								components={{ b: <Text is='strong' fontScale='p1b' /> }}
							/>
						</StatesSubtitle>
						<StatesActions>
							<StatesAction disabled={handleJoinClick.isPending} onClick={() => handleJoinClick.mutate({ rid, reference, type })}>
								{t('Join_channel')}
							</StatesAction>
						</StatesActions>
					</States>
				</RoomStateFrame>
			}
		/>
	);
};

export default NotSubscribedRoom;

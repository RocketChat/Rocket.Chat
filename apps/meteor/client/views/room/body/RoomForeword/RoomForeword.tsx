import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { isDirectMessageRoom } from '@rocket.chat/core-typings';
import { Stack, Text } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { useTranslation } from 'react-i18next';

import MessageListNotice from '../layout/MessageListNotice';
import RoomForewordFrame from './layout/RoomForewordFrame';
import RoomForewordUsernameList from './RoomForewordUsernameList';

export type RoomForewordProps = { user: IUser | null; room: IRoom };

const RoomForeword = ({ user, room }: RoomForewordProps) => {
	const { t } = useTranslation();

	if (!isDirectMessageRoom(room)) {
		return (
			<MessageListNotice>
				<Text fontScale='c1' color='default'>
					{t('Start_of_conversation')}
				</Text>
			</MessageListNotice>
		);
	}

	const usernames = room.usernames?.filter((username) => username !== user?.username);

	if (!usernames || usernames.length < 1) {
		return null;
	}

	return (
		<RoomForewordFrame>
			<Stack direction='row' align='center' justify='center' gap='x8'>
				{usernames.map((username, index) => (
					<UserAvatar key={index} size='x48' username={username} />
				))}
			</Stack>
			<Text fontScale='h4' color='default'>
				{t('Direct_message_you_have_joined')}
			</Text>
			<Stack direction='row' justify='center' gap='x8'>
				<RoomForewordUsernameList usernames={usernames} />
			</Stack>
		</RoomForewordFrame>
	);
};

export default RoomForeword;

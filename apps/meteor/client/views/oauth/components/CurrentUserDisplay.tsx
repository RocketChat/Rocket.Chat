import type { IUser } from '@rocket.chat/core-typings';
import { Stack, Text } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { UserStatus } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import TableIdentityCell from '../../../components/TableCells/TableIdentityCell';

export type CurrentUserDisplayProps = {
	user: IUser;
};

const CurrentUserDisplay = ({ user }: CurrentUserDisplayProps) => {
	const showRealNames = useSetting('UI_Use_Real_Name', false);
	const { t } = useTranslation();
	const { username, avatarETag, name, status } = user;

	return (
		<Stack gap='x8'>
			<Text is='p' fontScale='c2' color='hint'>
				{t('core.You_are_logged_in_as')}
			</Text>
			<TableIdentityCell
				media={username && <UserAvatar username={username} etag={avatarETag} size='x36' />}
				titleIcon={<UserStatus.UserStatus status={status} />}
				title={(showRealNames && name) || username}
				subtitle={username && `@${username.replace(/^@/, '')}`}
			/>
		</Stack>
	);
};

export default CurrentUserDisplay;

import type { IReadReceiptWithUser } from '@rocket.chat/core-typings';
import { Stack, Text } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { useUserDisplayName, useFormatDateAndTime } from '@rocket.chat/ui-client';

import IdentityCell from '../../../../components/IdentityCell';

const ReadReceiptRow = ({ user, ts }: IReadReceiptWithUser) => {
	const displayName = useUserDisplayName(user || {});
	const formatDateAndTime = useFormatDateAndTime({ withSeconds: true });

	return (
		<Stack is='li' direction='row' align='center' justify='space-between' gap='x8'>
			<IdentityCell media={<UserAvatar username={user?.username || ''} size='x24' />} title={displayName} />
			<Text is='span' fontScale='c1' color='hint'>
				{formatDateAndTime(ts)}
			</Text>
		</Stack>
	);
};

export default ReadReceiptRow;

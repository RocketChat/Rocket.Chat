import { Skeleton, Stack, Text } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { UserStatus } from '../../../../../components/UserStatus';

export type ContactManagerInfoProps = { userId: string };

const ContactManagerInfo = ({ userId }: ContactManagerInfoProps) => {
	const { t } = useTranslation();

	const getContactManagerByUsername = useEndpoint('GET', '/v1/users.info');
	const { data, isLoading, isSuccess, isError } = useQuery({
		queryKey: ['getContactManagerByUserId', userId],
		queryFn: async () => getContactManagerByUsername({ userId }),
	});

	if (isError) {
		return null;
	}

	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Contact_Manager')}</InfoPanelLabel>
			{isLoading && <Skeleton />}
			{isSuccess && (
				<Stack direction='row' align='center' gap='x8'>
					{data.user.username && <UserAvatar size='x18' username={data.user.username} />}
					<UserStatus status={data.user.status} />
					<Text fontScale='p2'>{data.user.name}</Text>
				</Stack>
			)}
		</InfoPanelField>
	);
};

export default ContactManagerInfo;

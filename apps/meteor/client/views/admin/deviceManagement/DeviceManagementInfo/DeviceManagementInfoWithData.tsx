import type { Serialized, DeviceManagementPopulatedSession } from '@rocket.chat/core-typings';
import { ContextualbarEmptyContent } from '@rocket.chat/fuselage';
import { ContextualbarHeader, ContextualbarClose, ContextualbarTitle, ContextualbarSkeletonBody } from '@rocket.chat/ui-client';
import { useEndpoint, useRoute } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import DeviceManagementInfo from './DeviceManagementInfo';
import { deviceManagementQueryKeys } from '../../../../lib/queryKeys';

const convertSessionFromAPI = ({
	loginAt,
	logoutAt,
	...rest
}: Serialized<DeviceManagementPopulatedSession>): DeviceManagementPopulatedSession => ({
	loginAt: new Date(loginAt),
	...(logoutAt && { logoutAt: new Date(logoutAt) }),
	...rest,
});

export type DeviceInfoWithDataProps = { deviceId: string };

const DeviceInfoWithData = ({ deviceId }: DeviceInfoWithDataProps) => {
	const { t } = useTranslation();
	const deviceManagementRouter = useRoute('device-management');

	const getSessionInfo = useEndpoint('GET', '/v1/sessions/info.admin');
	const { isPending, isError, data } = useQuery({
		queryKey: deviceManagementQueryKeys.sessionInfo(deviceId),
		queryFn: () => getSessionInfo({ sessionId: deviceId }),
	});

	if (isPending) {
		return <ContextualbarSkeletonBody />;
	}

	if (isError) {
		return (
			<>
				<ContextualbarHeader>
					<ContextualbarTitle>{t('Device_Info')}</ContextualbarTitle>
					<ContextualbarClose onClick={() => deviceManagementRouter.push({})} />
				</ContextualbarHeader>
				<ContextualbarEmptyContent
					icon='warning'
					iconVariation='danger'
					title={t('Something_went_wrong')}
					subtitle={t('We_Could_not_retrive_any_data')}
				/>
			</>
		);
	}

	return <DeviceManagementInfo {...convertSessionFromAPI(data)} />;
};

export default DeviceInfoWithData;

import { Skeleton } from '@rocket.chat/fuselage';
import { InfoPanelField, InfoPanelLabel, InfoPanelText } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

export type AppInfoFieldProps = {
	appId: string;
};

// This is a separate component to encapsulate its logic and in the future expand it to a field that shows more info on the App
export const AppInfoField = ({ appId }: AppInfoFieldProps) => {
	const { t } = useTranslation();

	const getAppInfo = useEndpoint('GET', `/apps/:id`, { id: appId });

	const { data, isLoading, isSuccess } = useQuery({
		queryKey: ['getAppInfo', appId],

		queryFn: async () => {
			return getAppInfo();
		},
	});

	return (
		<>
			<InfoPanelField is='dl'>
				<InfoPanelLabel is='dt'>{t('Actor')}</InfoPanelLabel>
				<InfoPanelText is='dd'>{t('App')}</InfoPanelText>
			</InfoPanelField>
			<InfoPanelField is='dl'>
				<InfoPanelLabel is='dt'>{isSuccess && data ? t('App_name') : t('App_id')}</InfoPanelLabel>
				{isLoading && (
					<InfoPanelText is='dd'>
						<Skeleton />
					</InfoPanelText>
				)}
				{isSuccess && data ? <InfoPanelText is='dd'>{data.app.name}</InfoPanelText> : <InfoPanelText is='dd'>{appId}</InfoPanelText>}
			</InfoPanelField>
		</>
	);
};

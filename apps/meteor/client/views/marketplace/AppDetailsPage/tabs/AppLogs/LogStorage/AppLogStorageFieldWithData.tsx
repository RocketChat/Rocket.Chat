import { Button, Callout, Skeleton } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import AppLogStorageField from './AppLogStorageField';
import { useAppLogStorage } from './useAppLogStorage';

export type AppLogStorageFieldWithDataProps = { appId: string };

const AppLogStorageFieldWithData = ({ appId }: AppLogStorageFieldWithDataProps) => {
	const { t } = useTranslation();
	const { data, isPending, isError, isFetching, refetch, setPolicy, isUpdating } = useAppLogStorage(appId);

	if (isPending) {
		return <Skeleton />;
	}

	if (isError) {
		return (
			<Callout
				type='danger'
				role='alert'
				actions={
					<Button size='small' loading={isFetching} onClick={() => refetch()}>
						{t('Retry')}
					</Button>
				}
			>
				{t('App_log_storage_load_error')}
			</Callout>
		);
	}

	return <AppLogStorageField policy={data.policy} disabled={isUpdating} onChange={setPolicy} />;
};

export default AppLogStorageFieldWithData;

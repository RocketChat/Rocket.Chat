import { Skeleton } from '@rocket.chat/fuselage';

import AppLogStorageField from './AppLogStorageField';
import { useAppLogStorage } from './useAppLogStorage';

export type AppLogStorageFieldWithDataProps = { appId: string };

const AppLogStorageFieldWithData = ({ appId }: AppLogStorageFieldWithDataProps) => {
	const { data, isPending, isError, setPolicy, isUpdating } = useAppLogStorage(appId);

	if (isPending) {
		return <Skeleton />;
	}

	if (isError) {
		return null;
	}

	return (
<AppLogStorageField policy={data.policy} disabled={isUpdating} onChange={setPolicy} />
	);
};

export default AppLogStorageFieldWithData;

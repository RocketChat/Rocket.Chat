import { Stack } from '@rocket.chat/fuselage';

import { usePrivateAppsEnabled } from '../hooks/usePrivateAppsEnabled';
import PrivateEmptyStateDefault from './PrivateEmptyStateDefault';
import PrivateEmptyStateUpgrade from './PrivateEmptyStateUpgrade';

const PrivateEmptyState = () => {
	const privateAppsEnabled = usePrivateAppsEnabled();

	return (
		<Stack grow justify='center'>
			{privateAppsEnabled ? <PrivateEmptyStateDefault /> : <PrivateEmptyStateUpgrade />}
		</Stack>
	);
};

export default PrivateEmptyState;

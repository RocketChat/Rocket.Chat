import { Callout } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { MatrixDeviceList } from '../../../lib/e2ee/matrix/MatrixClient';

type MatrixAccessNoticesProps = {
	list: MatrixDeviceList;
	offline?: boolean;
	missingSigner: boolean;
	pending: boolean;
};

const MatrixAccessNotices = ({ list, offline, missingSigner, pending }: MatrixAccessNoticesProps) => {
	const { t } = useTranslation();
	if (!offline && list.recoveryEnabled !== undefined && !list.devices.some(({ status }) => status === 'active')) {
		if (!list.recoveryEnabled) {
			return (
				<Callout type='danger' data-testid='matrix-history-unavailable'>
					{t('Federation_Matrix_Recovery_unavailable')}
				</Callout>
			);
		}
		if (pending) {
			return <Callout type='info'>{t('Federation_Matrix_Recovery_last_device')}</Callout>;
		}
	}

	return (
		<>
			{missingSigner && <Callout type='warning'>{t('Federation_Matrix_Signing_device_missing')}</Callout>}
			{pending && <Callout type='info'>{t('Federation_Matrix_Device_pending')}</Callout>}
		</>
	);
};

export default MatrixAccessNotices;

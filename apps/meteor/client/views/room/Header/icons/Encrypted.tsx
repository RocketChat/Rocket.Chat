import type { IRoom } from '@rocket.chat/core-typings';
import { HeaderState } from '@rocket.chat/ui-client';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { protectionLabels, useE2EERoomProtection } from '../../../../hooks/useE2EEProtection';

export type EncryptedProps = { room: IRoom };

const Encrypted = ({ room }: EncryptedProps) => {
	const { t } = useTranslation();
	const protection = useE2EERoomProtection(room);

	return protection === 'none' ? null : <HeaderState title={t(protectionLabels[protection])} icon='key' color='status-font-on-success' />;
};

export default memo(Encrypted);

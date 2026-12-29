import type { IRoom } from '@rocket.chat/core-typings';
import { markMatrixUse } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { States, StatesAction, StatesActions, StatesSubtitle, StatesTitle } from '@rocket.chat/fuselage';
import { useUserId } from '@rocket.chat/ui-contexts';
import MatrixAccessLayout from '@rocket.chat/ui-e2ee/layout/MatrixAccessLayout';
import { recoveryHint } from '@rocket.chat/ui-e2ee/recovery/recoveryLabels';
import { useMatrixRoomAccess } from '@rocket.chat/ui-e2ee/recovery/useMatrixRecoveryStatus';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useStoredItem } from '../../hooks/useStoredItem';
import { STORAGE_KEYS } from '../../lib/sdk/storage';
import { useRoomEncryption } from './Header/icons/useRoomEncryption';

const MatrixRoomAccess = lazy(() => import('@rocket.chat/ui-e2ee/access/MatrixRoomAccess'));

export type MatrixRecoveryPromptProps = { room: IRoom; children?: ReactNode };

const MatrixRecoveryPrompt = ({ room, children }: MatrixRecoveryPromptProps) => {
	const { t } = useTranslation();
	const userId = useUserId();
	const mode = useRoomEncryption(room);
	const device = useStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	const enabled = Boolean(userId && mode === 'matrix' && device);
	const { status, offline, refresh, checking } = useMatrixRoomAccess(enabled, device);

	useEffect(() => {
		if (enabled) markMatrixUse(`rc-matrix:${device}`);
	}, [device, enabled]);

	if (mode !== 'matrix') return children;

	const loading = (
		<MatrixAccessLayout>
			<StatesTitle>{t('Loading')}</StatesTitle>
		</MatrixAccessLayout>
	);
	if (enabled && checking && !offline) return loading;

	const list = typeof status === 'object' ? status : undefined;
	const current = list?.devices.find(({ deviceId }) => deviceId === list.currentDeviceId);
	const changed = list?.identityChanges?.includes(list.userId);
	if (!list || !current || changed || (offline && current.status === 'pending')) {
		const review = typeof status === 'string' || changed;
		return (
			<MatrixAccessLayout>
				<States>
					<StatesTitle>{t('Federation_Matrix_Access_check')}</StatesTitle>
					<StatesSubtitle>{review ? t(recoveryHint('review', status)) : t('Federation_Matrix_Device_error')}</StatesSubtitle>
					<StatesActions wrap align='center'>
						<StatesAction is='a' href='/home' variant='secondary'>
							{t('Back_to_home')}
						</StatesAction>
						{review || !device ? (
							<StatesAction is='a' href='/account/security#matrix-devices'>
								{t('Federation_Matrix_Devices')}
							</StatesAction>
						) : (
							<StatesAction onPress={refresh}>{t('Retry')}</StatesAction>
						)}
					</StatesActions>
				</States>
			</MatrixAccessLayout>
		);
	}

	return (
		<Suspense fallback={loading}>
			<MatrixRoomAccess key={`${userId}:${device}:${room._id}`} list={list} active={current.status === 'active'} refresh={refresh}>
				{children}
			</MatrixRoomAccess>
		</Suspense>
	);
};

export default MatrixRecoveryPrompt;

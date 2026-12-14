import { GenericModal } from '@rocket.chat/ui-client';
import { useRouter } from '@rocket.chat/ui-contexts';
import type { MouseEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';

export type WarningModalProps = {
	onConfirm: () => void;
	onCancel: () => void;
};

const WarningModal = ({ onConfirm, onCancel }: WarningModalProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const roomsRoute = { name: 'admin-ABAC', params: { tab: 'rooms' } } as const;
	const handleNavigate = (e: MouseEvent<HTMLAnchorElement>) => {
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
			return;
		}
		e.preventDefault();
		onCancel();
		router.navigate(roomsRoute);
	};

	return (
		<GenericModal
			title={t('ABAC_Warning_Modal_Title')}
			variant='secondary-danger'
			confirmText={t('ABAC_Warning_Modal_Confirm_Text')}
			cancelText={t('Cancel')}
			onConfirm={onConfirm}
			onCancel={onCancel}
			onClose={onCancel}
			onDismiss={onCancel}
		>
			<Trans i18nKey='ABAC_Warning_Modal_Content'>
				You will not be able to automatically or manually manage users in existing ABAC-managed rooms. To restore a room&apos;s default
				access control, it must be removed from ABAC management in
				<a href={router.buildRoutePath(roomsRoute)} onClick={handleNavigate}>
					ABAC {'>'} Rooms
				</a>
				.
			</Trans>
		</GenericModal>
	);
};

export default WarningModal;

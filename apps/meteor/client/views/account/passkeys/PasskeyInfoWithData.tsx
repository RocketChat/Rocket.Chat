import {
	ContextualbarClose,
	ContextualbarEmptyContent,
	ContextualbarHeader,
	ContextualbarSkeletonBody,
	ContextualbarTitle,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import PasskeyInfo from './PasskeyInfo';
import { usePasskeyActions } from './usePasskeyActions';
import { usePasskeys } from './usePasskeys';

export type PasskeyInfoWithDataProps = {
	passkeyId: string;
	onClose: () => void;
};

const PasskeyInfoWithData = ({ passkeyId, onClose }: PasskeyInfoWithDataProps) => {
	const { t } = useTranslation();
	const { data: passkeys, isPending } = usePasskeys();
	const { renamePasskey, removePasskey } = usePasskeyActions({ onRemoved: onClose });
	const passkey = passkeys?.find(({ _id }) => _id === passkeyId);

	return (
		<>
			<ContextualbarHeader>
				<ContextualbarTitle>{t('Passkey_details')}</ContextualbarTitle>
				<ContextualbarClose onClick={onClose} />
			</ContextualbarHeader>
			{isPending && <ContextualbarSkeletonBody />}
			{!isPending && !passkeys && (
				<ContextualbarEmptyContent icon='warning' title={t('Something_went_wrong')} subtitle={t('Please_try_again')} />
			)}
			{passkeys && !passkey && <ContextualbarEmptyContent title={t('Passkey_not_found')} />}
			{passkey && <PasskeyInfo passkey={passkey} onRename={() => renamePasskey(passkey)} onRemove={() => removePasskey(passkey)} />}
		</>
	);
};

export default PasskeyInfoWithData;

import type { IAbacSecurityPolicy, Serialized } from '@rocket.chat/core-typings';
import { GenericModal } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import SecurityPolicyOverview from './SecurityPolicyOverview';

export type SecurityPolicyDetailsModalProps = {
	policy: Serialized<Omit<IAbacSecurityPolicy, 'xml'>>;
	onClose: () => void;
};

/**
 * What the active security policy holds, for an administrator to read without changing anything.
 */
const SecurityPolicyDetailsModal = ({ policy, onClose }: SecurityPolicyDetailsModalProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal
			variant='warning'
			icon={null}
			title={t('ABAC_Security_Policy')}
			confirmText={t('Done')}
			onConfirm={onClose}
			onClose={onClose}
		>
			<SecurityPolicyOverview
				file={{ name: policy.fileName ?? `${policy.name}.xml`, size: policy.sizeBytes }}
				policy={{ id: policy.policyId, name: policy.name, version: policy.version, description: policy.description }}
			/>
		</GenericModal>
	);
};

export default SecurityPolicyDetailsModal;

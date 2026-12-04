import type { SecurityLabelDetails } from '@rocket.chat/core-typings';
import { Modal, ModalClose, ModalContent, ModalHeader, ModalTitle } from '@rocket.chat/fuselage';
import { Field, FieldGroup, FieldLabel, FieldRow } from '@rocket.chat/fuselage-forms';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import SecurityLabelDetailsBody from './layout/SecurityLabelDetailsBody';
import SecurityLabelDetailsCaption from './layout/SecurityLabelDetailsCaption';
import SecurityLabelDetailsChip from './layout/SecurityLabelDetailsChip';
import SecurityLabelDetailsValue from './layout/SecurityLabelDetailsValue';
import SecurityLabelDot from './layout/SecurityLabelDot';

type SecurityLabelDetailsModalProps = {
	details: SecurityLabelDetails;
	/** Who the label was applied by, as the message list names people */
	appliedBy?: string;
	/** When the label was applied, formatted for the reader */
	appliedAt?: string;
	onClose: () => void;
};

/**
 * Everything a message's label is made of, read-only: the policy it is under, who applied it and when, its
 * classification and the categories of each tag.
 */
const SecurityLabelDetailsModal = ({ details, appliedBy, appliedAt, onClose }: SecurityLabelDetailsModalProps) => {
	const { t } = useTranslation();
	const titleId = useId();
	const { policyName, policyVersion, classification, tags } = details;
	const caption = [
		policyVersion
			? t('ABAC_Security_Label_Details_Policy_Version', { policy: policyName, version: policyVersion })
			: t('ABAC_Security_Label_Details_Policy', { policy: policyName }),
		...(appliedBy && appliedAt ? [t('ABAC_Security_Label_Details_Applied', { name: appliedBy, time: appliedAt })] : []),
	];

	return (
		<Modal aria-labelledby={titleId}>
			<ModalHeader>
				<ModalTitle id={titleId}>{t('ABAC_Security_Label_Details')}</ModalTitle>
				<ModalClose aria-label={t('Close')} onClick={onClose} />
			</ModalHeader>
			<ModalContent>
				<SecurityLabelDetailsBody>
					<SecurityLabelDetailsCaption lines={caption} />
					<FieldGroup>
						<Field>
							<FieldLabel>{t('ABAC_Classification')}</FieldLabel>
							<FieldRow>
								<SecurityLabelDetailsValue>
									{classification && (
										<SecurityLabelDetailsChip icon={<SecurityLabelDot color={classification.color} size='x16' />}>
											{classification.marking}
										</SecurityLabelDetailsChip>
									)}
								</SecurityLabelDetailsValue>
							</FieldRow>
						</Field>
						{tags.map(({ name, tagType, categories }) => (
							<Field key={`${tagType}|${name}`}>
								<FieldLabel>{name}</FieldLabel>
								<FieldRow>
									<SecurityLabelDetailsValue>
										{categories.map((category) => (
											<SecurityLabelDetailsChip key={category}>{category}</SecurityLabelDetailsChip>
										))}
									</SecurityLabelDetailsValue>
								</FieldRow>
							</Field>
						))}
					</FieldGroup>
				</SecurityLabelDetailsBody>
			</ModalContent>
		</Modal>
	);
};

export default SecurityLabelDetailsModal;

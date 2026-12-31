import type { IContactPublic, Serialized } from '@rocket.chat/core-typings';
import { Chip, Divider, Stack } from '@rocket.chat/fuselage';
import { BaseAvatar } from '@rocket.chat/ui-avatar';
import {
	ContextualbarClose,
	ContextualbarDialog,
	ContextualbarHeader,
	ContextualbarIcon,
	ContextualbarScrollableContent,
	ContextualbarTitle,
	InfoPanel,
	InfoPanelField,
	InfoPanelLabel,
	InfoPanelSection,
	InfoPanelText,
	InfoPanelTitle,
} from '@rocket.chat/ui-client';
import { useContactAvatarPath } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import ContactInfoEntry from './ContactInfoEntry';
import ContactMenu from './ContactMenu';
import { useComposeEmail } from './hooks/useComposeEmail';
import { useContactCall } from './hooks/useContactCall';
import { useContactLabel } from './hooks/useContactLabel';

export type ContactInfoProps = {
	contact: Serialized<IContactPublic>;
	onEdit: () => void;
	onClose: () => void;
};

const ContactInfo = ({ contact, onEdit, onClose }: ContactInfoProps) => {
	const { t } = useTranslation();
	const labelOf = useContactLabel();
	const { canCall, isCallInProgress, call } = useContactCall();
	const composeEmail = useComposeEmail();
	const { _id, source, displayName, emails, phones, categories, companyName, officeLocation, avatarETag, _updatedAt } = contact;
	const getContactAvatarPath = useContactAvatarPath();

	// A labelled address says something an unlabelled one does not, so it gets its own field to say it in.
	const plainEmails = emails.filter(({ label }) => !label);
	const labelledEmails = emails.filter(({ label }) => label);

	return (
		<ContextualbarDialog onClose={onClose}>
			<ContextualbarHeader>
				<ContextualbarIcon name='address-book' />
				<ContextualbarTitle>{t('Contact_info')}</ContextualbarTitle>
				<ContactMenu contact={contact} onEdit={onEdit} onDeleted={onClose} />
				<ContextualbarClose onClick={onClose} />
			</ContextualbarHeader>
			<ContextualbarScrollableContent>
				<InfoPanel>
					<InfoPanelSection>
						<InfoPanelTitle
							title={displayName}
							icon={<BaseAvatar size='x32' url={getContactAvatarPath({ contactId: _id, etag: avatarETag ?? _updatedAt })} />}
						/>
					</InfoPanelSection>
					<InfoPanelSection>
						{!!emails.length && <Divider />}

						{!!plainEmails.length && (
							<InfoPanelField>
								<InfoPanelLabel>{t('Email')}</InfoPanelLabel>
								{plainEmails.map(({ address }, index) => (
									<ContactInfoEntry
										key={`email-${index}-${address}`}
										text={address}
										actionIcon='mail'
										actionLabel={t('Email')}
										onAction={() => composeEmail(address)}
									/>
								))}
							</InfoPanelField>
						)}

						{labelledEmails.map(({ address, label }, index) => (
							<InfoPanelField key={`labelled-email-${index}-${address}`}>
								<InfoPanelLabel>{`${t('Email')} (${labelOf(label)})`}</InfoPanelLabel>
								<ContactInfoEntry text={address} actionIcon='mail' actionLabel={t('Email')} onAction={() => composeEmail(address)} />
							</InfoPanelField>
						))}

						{!!phones.length && <Divider />}

						{phones.map(({ raw, label }, index) => {
							const resolved = labelOf(label);

							return (
								<InfoPanelField key={`phone-${index}-${raw}`}>
									<InfoPanelLabel>{resolved ? `${t('Phone')} (${resolved})` : t('Phone')}</InfoPanelLabel>
									<ContactInfoEntry
										text={raw}
										actionIcon='phone'
										actionLabel={isCallInProgress ? t('Call_in_progress') : t('Call')}
										onAction={canCall ? () => call(raw) : undefined}
									/>
								</InfoPanelField>
							);
						})}

						{!!categories?.length && (
							<>
								<Divider />
								<InfoPanelField>
									<InfoPanelLabel>{t('Category')}</InfoPanelLabel>
									<Stack direction='row' wrap gap='x4'>
										{categories.map((category) => (
											<Chip key={category}>{category}</Chip>
										))}
									</Stack>
								</InfoPanelField>
							</>
						)}

						{companyName && (
							<InfoPanelField>
								<InfoPanelLabel>{t('Company')}</InfoPanelLabel>
								<InfoPanelText>{companyName}</InfoPanelText>
							</InfoPanelField>
						)}

						{officeLocation && (
							<InfoPanelField>
								<InfoPanelLabel>{t('Office_location')}</InfoPanelLabel>
								<InfoPanelText>{officeLocation}</InfoPanelText>
							</InfoPanelField>
						)}

						<Divider />

						<InfoPanelField>
							<InfoPanelLabel>{t('Source')}</InfoPanelLabel>
							<InfoPanelText>{source === 'local' ? 'Rocket.Chat' : 'Outlook'}</InfoPanelText>
						</InfoPanelField>
					</InfoPanelSection>
				</InfoPanel>
			</ContextualbarScrollableContent>
		</ContextualbarDialog>
	);
};

export default ContactInfo;

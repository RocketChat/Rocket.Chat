import type { ILivechatContact } from '@rocket.chat/core-typings';
import { ContextualbarScrollableContent, InfoPanelField, InfoPanelLabel, InfoPanel } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ContactInfoDetailsEntry from './ContactInfoDetailsEntry';
import ContactInfoPhoneEntry from './ContactInfoPhoneEntry';
import ContactManagerInfo from './ContactManagerInfo';
import { useFormatDate } from '../../../../../hooks/useFormatDate';
import CustomField from '../../../components/CustomField';
import Info from '../../../components/Info';

export type ContactInfoDetailsProps = {
	contact: Pick<ILivechatContact, '_id' | 'unknown'>;
	emails?: string[];
	phones?: string[];
	createdAt: string;
	customFieldEntries: [string, string | unknown][];
	contactManager?: string;
};

const ContactInfoDetails = ({ contact, emails, phones, createdAt, customFieldEntries, contactManager }: ContactInfoDetailsProps) => {
	const { t } = useTranslation();
	const formatDate = useFormatDate();

	return (
		<ContextualbarScrollableContent gap={0}>
			<InfoPanel>
				{emails?.length ? (
					<InfoPanelField>
						<InfoPanelLabel id={`${contact._id}-emails`}>{t('Email')}</InfoPanelLabel>
						<ul aria-labelledby={`${contact._id}-emails`}>
							{emails.map((email) => (
								<ContactInfoDetailsEntry key={email} is='li' icon='mail' value={email} />
							))}
						</ul>
					</InfoPanelField>
				) : null}

				{phones?.length ? (
					<InfoPanelField>
						<InfoPanelLabel id={`${contact._id}-phones`}>{t('Phone')}</InfoPanelLabel>
						<ul aria-labelledby={`${contact._id}-phones`}>
							{phones.map((phone) => (
								<ContactInfoPhoneEntry key={phone} is='li' contact={contact} value={phone} />
							))}
						</ul>
					</InfoPanelField>
				) : null}

				{contactManager ? <ContactManagerInfo userId={contactManager} /> : null}

				{createdAt && (
					<InfoPanelField>
						<InfoPanelLabel id={`${contact._id}-created-at`}>{t('Created_at')}</InfoPanelLabel>
						<Info aria-labelledby={`${contact._id}-created-at`}>{formatDate(createdAt)}</Info>
					</InfoPanelField>
				)}

				{customFieldEntries.map(([key, value]) => (
					<CustomField key={key} id={key} value={value as string} />
				))}
			</InfoPanel>
		</ContextualbarScrollableContent>
	);
};

export default ContactInfoDetails;

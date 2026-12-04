import type { ILivechatContact } from '@rocket.chat/core-typings';
import { States, StatesIcon, StatesTitle } from '@rocket.chat/fuselage';
import {
	VirtualizedScrollbars,
	ContextualbarContent,
	ContextualbarEmptyContent,
	ContextualbarSkeletonContent,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import ContactInfoChannelsItem from './ContactInfoChannelsItem';
import ContextualbarListSummary from '../../../../../components/ContextualbarListSummary';
import ListViewport from '../../../../../components/ListViewport';
import useOutboundProvidersList from '../../../components/outboundMessage/hooks/useOutboundProvidersList';

export type ContactInfoChannelsProps = {
	contact: Pick<ILivechatContact, '_id' | 'unknown'>;
};

const ContactInfoChannels = ({ contact }: ContactInfoChannelsProps) => {
	const { t } = useTranslation();

	const getContactChannels = useEndpoint('GET', '/v1/omnichannel/contacts.channels');
	const { data, isError, isPending } = useQuery({
		queryKey: ['getContactChannels', contact._id],
		queryFn: () => getContactChannels({ contactId: contact._id }),
	});

	const { data: providers = [] } = useOutboundProvidersList({
		select: (data) => data.providers.map((provider) => provider.providerId),
	});

	if (isPending) {
		return (
			<ContextualbarContent flush>
				<ContextualbarSkeletonContent />
			</ContextualbarContent>
		);
	}

	if (isError) {
		return (
			<ContextualbarContent flush>
				<States>
					<StatesIcon name='warning' variation='danger' />
					<StatesTitle>{t('Something_went_wrong')}</StatesTitle>
				</States>
			</ContextualbarContent>
		);
	}

	return (
		<ContextualbarContent flush spaced>
			{data.channels?.length === 0 && (
				<ContextualbarEmptyContent icon='balloon' title={t('No_channels_yet')} subtitle={t('No_channels_yet_description')} />
			)}
			{data.channels && data.channels.length > 0 && (
				<>
					<ContextualbarListSummary>{t('Last_contacts')}</ContextualbarListSummary>
					<ListViewport role='list' aria-label={t('Last_contacts')}>
						<VirtualizedScrollbars>
							<Virtuoso
								totalCount={data.channels.length}
								overscan={25}
								data={data?.channels}
								itemContent={(index, data) => (
									<ContactInfoChannelsItem
										key={index}
										{...data}
										contact={contact}
										canSendOutboundMessage={data.details.id ? providers.includes(data.details.id) : false}
									/>
								)}
							/>
						</VirtualizedScrollbars>
					</ListViewport>
				</>
			)}
		</ContextualbarContent>
	);
};

export default ContactInfoChannels;

import type { IOmnichannelGenericRoom, IVisitor } from '@rocket.chat/core-typings';
import { Avatar } from '@rocket.chat/fuselage';
import { FormSkeleton, InfoPanelField, InfoPanelLabel, InfoPanelText } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { UserStatus } from '../../../../components/UserStatus';
import { roomCoordinator } from '../../../../lib/rooms/roomCoordinator';
import Info from '../../components/Info';
import AgentInfoDetails from '../../components/layout/AgentInfoDetails';

export type ContactFieldProps = {
	contact: IVisitor;
	room: IOmnichannelGenericRoom;
};

const ContactField = ({ contact, room }: ContactFieldProps) => {
	const { t } = useTranslation();
	const { status } = contact;
	const { fname, t: type } = room;
	const avatarUrl = roomCoordinator.getRoomDirectives(type).getAvatarPath(room) || '';

	const getVisitorInfo = useEndpoint('GET', '/v1/livechat/visitors.info');
	const { data, isPending, isError } = useQuery({
		queryKey: ['/v1/livechat/visitors.info', contact._id],
		queryFn: () => getVisitorInfo({ visitorId: contact._id }),
	});

	if (isPending) {
		return <FormSkeleton pi={24} />;
	}

	if (isError || !data?.visitor) {
		return (
			<InfoPanelField>
				<InfoPanelLabel>{t('Contact')}</InfoPanelLabel>
				<InfoPanelText>{t('Unavailable')}</InfoPanelText>
			</InfoPanelField>
		);
	}

	const {
		visitor: { username, name, phone },
	} = data;

	const displayName = name || username;
	const phoneNumber = phone?.[0]?.phoneNumber;
	const contactIdentifier = [...new Set([username, phoneNumber])].filter(Boolean).join(' · ');

	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Contact')}</InfoPanelLabel>
			<Info style={{ display: 'flex' }}>
				<Avatar size='x40' title={fname} url={avatarUrl} />
				<AgentInfoDetails marginInlineStart='x8' name={displayName} shortName={contactIdentifier} status={<UserStatus status={status} />} />
			</Info>
		</InfoPanelField>
	);
};

export default ContactField;

import {
	ContextualbarClose,
	ContextualbarHeader,
	ContextualbarSkeletonBody,
	ContextualbarTitle,
	GenericError,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import PeerClearanceContextualBar from './PeerClearanceContextualBar';
import { ABACQueryKeys } from '../../../../lib/queryKeys';

export type PeerClearanceContextualBarWithDataProps = {
	domain: string;
	onClose: () => void;
};

const PeerClearanceContextualBarWithData = ({ domain, onClose }: PeerClearanceContextualBarWithDataProps) => {
	const { t } = useTranslation();
	const getClearance = useEndpoint('GET', '/v1/abac/xmpp/peers/:domain/clearance', { domain });
	const { data, isLoading, isError, refetch } = useQuery({
		queryKey: ABACQueryKeys.xmppPeers.peer(domain),
		queryFn: () => getClearance(),
		staleTime: 0,
	});

	if (isLoading) {
		return <ContextualbarSkeletonBody />;
	}

	if (isError || !data) {
		return (
			<>
				<ContextualbarHeader>
					<ContextualbarTitle>{t('ABAC_Xmpp_Peer_Clearance_Edit')}</ContextualbarTitle>
					<ContextualbarClose onClick={onClose} />
				</ContextualbarHeader>
				<GenericError buttonAction={() => void refetch()} buttonTitle={t('Retry')} />
			</>
		);
	}

	return <PeerClearanceContextualBar peer={{ domain: data.peer._id, attributes: data.peer.abacAttributes }} onClose={onClose} />;
};

export default PeerClearanceContextualBarWithData;

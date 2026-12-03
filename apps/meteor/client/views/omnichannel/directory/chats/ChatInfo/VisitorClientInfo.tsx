import { FormSkeleton, InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import UAParser from 'ua-parser-js';

import { omnichannelQueryKeys } from '../../../../../lib/queryKeys';
import Info from '../../../components/Info';

export type VisitorClientInfoProps = {
	uid: string;
};

const VisitorClientInfo = ({ uid }: VisitorClientInfoProps) => {
	const { t } = useTranslation();
	const getVisitorInfo = useEndpoint('GET', '/v1/livechat/visitors.info');
	const {
		isPending,
		isError,
		data: visitor,
	} = useQuery({
		queryKey: omnichannelQueryKeys.visitorInfo(uid),
		queryFn: async () => {
			const { visitor } = await getVisitorInfo({ visitorId: uid });
			return visitor;
		},
	});

	if (isPending) {
		return <FormSkeleton pi={24} />;
	}

	if (isError || !visitor.userAgent) {
		return null;
	}

	const ua = new UAParser();
	ua.setUA(visitor.userAgent);
	const clientData = {
		os: `${ua.getOS().name} ${ua.getOS().version}`,
		browser: `${ua.getBrowser().name} ${ua.getBrowser().version}`,
		host: visitor.host,
		ip: visitor.ip,
	};

	return (
		<>
			{clientData.os && (
				<InfoPanelField>
					<InfoPanelLabel>{t('OS')}</InfoPanelLabel>
					<Info>{clientData.os}</Info>
				</InfoPanelField>
			)}
			{clientData.browser && (
				<InfoPanelField>
					<InfoPanelLabel>{t('Browser')}</InfoPanelLabel>
					<Info>{clientData.browser}</Info>
				</InfoPanelField>
			)}
			{clientData.host && (
				<InfoPanelField>
					<InfoPanelLabel>{t('Host')}</InfoPanelLabel>
					<Info>{clientData.host}</Info>
				</InfoPanelField>
			)}
			{clientData.ip && (
				<InfoPanelField>
					<InfoPanelLabel>{t('IP')}</InfoPanelLabel>
					<Info>{clientData.ip}</Info>
				</InfoPanelField>
			)}
		</>
	);
};

export default VisitorClientInfo;

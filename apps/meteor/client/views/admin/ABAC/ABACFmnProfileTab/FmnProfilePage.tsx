import { FormSkeleton, GenericError } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import FmnProfileReport from './FmnProfileReport';
import FmnProfileReportBody from './layout/FmnProfileReportBody';
import { ABACQueryKeys } from '../../../../lib/queryKeys';
import { useOpenFmnProfileTarget } from '../hooks/useOpenFmnProfileTarget';

/**
 * The FMN profile tab: the XMPP service's report of the FMN Spiral 6 profile, read fresh each time the tab opens.
 */
const FmnProfilePage = () => {
	const { t } = useTranslation();
	const getStatus = useEndpoint('GET', '/v1/xmpp/fmn-profile');
	const openTarget = useOpenFmnProfileTarget();
	const { data, isLoading, isError, refetch } = useQuery({
		queryKey: ABACQueryKeys.fmnProfile(),
		queryFn: () => getStatus(),
		staleTime: 0,
	});

	if (isError) {
		return <GenericError title={t('XMPP_FMN_Profile_Unavailable')} buttonAction={() => void refetch()} buttonTitle={t('Retry')} />;
	}

	return (
		<FmnProfileReportBody>
			{isLoading || !data ? <FormSkeleton /> : <FmnProfileReport on={data.on} deviations={data.deviations} onOpen={openTarget} />}
		</FmnProfileReportBody>
	);
};

export default FmnProfilePage;

import { useSyncExternalStore } from 'react';

import { withErrorBoundary } from '../../components/withErrorBoundary';
import * as banners from '../../lib/banners';
import MessageRecovery from '../e2e/MessageRecovery';
import { useUserBanners } from './hooks/useUserBanners';
import LegacyBanner from './LegacyBanner';
import UiKitBanner from './UiKitBanner';

const BannerRegion = () => {
	const payload = useSyncExternalStore(...banners.firstSubscription);

	useUserBanners();

	return (
		<>
			<MessageRecovery />
			{payload &&
				(banners.isLegacyPayload(payload) ? <LegacyBanner config={payload} /> : <UiKitBanner key={payload.viewId} initialView={payload} />)}
		</>
	);
};

export default withErrorBoundary(BannerRegion);

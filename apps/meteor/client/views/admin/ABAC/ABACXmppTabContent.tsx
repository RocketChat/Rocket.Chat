import FmnProfilePage from './ABACFmnProfileTab/FmnProfilePage';
import PeerClearancesPage from './ABACPeerClearancesTab/PeerClearancesPage';
import type { ABACTab } from './hooks/useABACTabPermissions';

export type ABACXmppTabContentProps = {
	tab?: string;
	tabPermissions: Record<ABACTab, boolean>;
};

/**
 * The tabs about XMPP federation: the remote servers' clearances and the FMN profile report.
 */
const ABACXmppTabContent = ({ tab, tabPermissions }: ABACXmppTabContentProps) => {
	if (tab === 'peer-clearances' && tabPermissions['peer-clearances']) {
		return <PeerClearancesPage />;
	}

	if (tab === 'fmn-profile' && tabPermissions['fmn-profile']) {
		return <FmnProfilePage />;
	}

	return null;
};

export default ABACXmppTabContent;

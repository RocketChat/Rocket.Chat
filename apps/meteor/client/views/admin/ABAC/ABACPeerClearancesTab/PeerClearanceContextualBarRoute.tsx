import PeerClearanceContextualBar from './PeerClearanceContextualBar';
import PeerClearanceContextualBarWithData from './PeerClearanceContextualBarWithData';

export type PeerClearanceContextualBarRouteProps = {
	context: string;
	domain?: string;
	onClose: () => void;
};

/**
 * The side panel the Server clearances tab opens: a new clearance, or the one a domain holds.
 */
const PeerClearanceContextualBarRoute = ({ context, domain, onClose }: PeerClearanceContextualBarRouteProps) => {
	if (context === 'new') {
		return <PeerClearanceContextualBar onClose={onClose} />;
	}

	if (context === 'edit' && domain) {
		return <PeerClearanceContextualBarWithData domain={domain} onClose={onClose} />;
	}

	return null;
};

export default PeerClearanceContextualBarRoute;

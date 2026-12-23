import type { ExternalUserProps } from './ExternalUser.js';
import { ExternalUser, InternalUser } from './index.js';
import type { InternalUserProps } from './InternalUser.js';

export type PeerInfoProps = InternalUserProps | ExternalUserProps;

const PeerInfo = (props: PeerInfoProps) => {
	if ('number' in props) {
		return <ExternalUser {...props} />;
	}

	return <InternalUser {...props} />;
};

export default PeerInfo;

import type { ExternalPeerInfo, PeerInfo } from '../context/index.js';
import { isInternalPeer } from './isInternalPeer.js';
import { isUnknownPeer } from './isUnknownPeer.js';

export function isExternalPeer(info: PeerInfo): info is ExternalPeerInfo {
	return !isUnknownPeer(info) && !isInternalPeer(info) && 'number' in info;
}

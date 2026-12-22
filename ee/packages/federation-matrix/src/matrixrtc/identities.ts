import { sfuGetLiveKitIdentityFor } from './derive';
import type { AnnouncedMembership } from './events';

type Member = Pick<AnnouncedMembership, 'userId' | 'deviceId'>;

/** The identity this server mints for one of its users: the one Element Call derives from a membership naming a token service. */
export const localLiveKitIdentityFor = ({ userId, deviceId }: Member): string => sfuGetLiveKitIdentityFor(userId, deviceId);

/**
 * The identity a member of another server publishes as: the one Element Call derives from their membership
 * ([protocol §4.1](../../../../../docs/features/video-conference-federation/protocol.md)).
 */
export const remoteLiveKitIdentityFor = ({ userId, deviceId }: Member): string => sfuGetLiveKitIdentityFor(userId, deviceId);

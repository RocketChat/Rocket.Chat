import { legacyLiveKitIdentityFor, sfuGetLiveKitIdentityFor } from './derive';
import type { AnnouncedMembership } from './events';

type Member = Pick<AnnouncedMembership, 'userId' | 'deviceId' | 'memberId'>;

/**
 * The identity this server mints for one of its users: in either profile, the one current Element Call derives from a
 * membership that names a token service.
 */
export const localLiveKitIdentityFor = ({ userId, deviceId }: Pick<Member, 'userId' | 'deviceId'>): string =>
	sfuGetLiveKitIdentityFor(userId, deviceId);

/**
 * Every identity a member of another server may publish as, since each client generation derives it differently from
 * the same membership ([protocol §4.1](../../../../../docs/features/video-conference-federation/protocol.md)). The
 * first is what current Element Call uses for that membership.
 */
export const remoteLiveKitIdentitiesFor = ({
	form,
	userId,
	deviceId,
	memberId,
}: Member & Pick<AnnouncedMembership, 'form'>): { livekitIdentity: string; livekitIdentityAliases: string[] } => {
	const candidates =
		form === 'compatibility'
			? [sfuGetLiveKitIdentityFor(userId, deviceId)]
			: [sfuGetLiveKitIdentityFor(userId, deviceId), legacyLiveKitIdentityFor(userId, deviceId, memberId)];

	const [livekitIdentity, ...livekitIdentityAliases] = [...new Set(candidates)];

	return { livekitIdentity, livekitIdentityAliases };
};

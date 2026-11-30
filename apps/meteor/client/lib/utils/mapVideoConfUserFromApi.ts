import type { IVideoConferenceProviderParticipant, IVideoConferenceUser, Serialized } from '@rocket.chat/core-typings';

/** Revives the dates on one connection the provider reported, a member's or one that belongs to nobody. */
export const mapVideoConfProviderParticipantFromApi = ({
	connectedAt,
	leftAt,
	...participant
}: Serialized<IVideoConferenceProviderParticipant>): IVideoConferenceProviderParticipant => ({
	...participant,
	connectedAt: new Date(connectedAt),
	...(leftAt && { leftAt: new Date(leftAt) }),
});

/**
 * Revives the dates on a conference member. Membership carries several optional timestamps and each one
 * arrives as a string over REST, so they are handled in one place — adding a field to
 * `IVideoConferenceUser` without deserializing it here is otherwise only caught by a type error at the
 * consumer, far from the cause.
 */
export const mapVideoConfUserFromApi = ({
	ts,
	joinedAt,
	declinedAt,
	leftAt,
	lastSeenAt,
	ringingAt,
	providerParticipants,
	...user
}: Serialized<IVideoConferenceUser>): IVideoConferenceUser => ({
	...user,
	ts: new Date(ts),
	...(joinedAt && { joinedAt: new Date(joinedAt) }),
	...(declinedAt && { declinedAt: new Date(declinedAt) }),
	...(leftAt && { leftAt: new Date(leftAt) }),
	...(lastSeenAt && { lastSeenAt: new Date(lastSeenAt) }),
	...(ringingAt && { ringingAt: new Date(ringingAt) }),
	...(providerParticipants && { providerParticipants: providerParticipants.map(mapVideoConfProviderParticipantFromApi) }),
});

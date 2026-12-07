import type { IRocketChatRecord } from './IRocketChatRecord';
import type { IRoom } from './IRoom';
import type { IUser } from './IUser';

/**
 * A conference somebody booked ahead of time, as it was asked for.
 *
 * It is never consumed: every conference started from it is built from the same record, and its alias stays
 * reserved for it, so the same link and number keep reaching a fresh conference after the last one ended.
 */
export interface IScheduledConference extends IRocketChatRecord {
	/** The user the requester's email address resolved to, who is made the creator — and so the host — of every conference. */
	uid: IUser['_id'];
	requesterEmail: string;
	/** As received: matched to users each time a conference starts, so people who join the workspace later count. */
	inviteeEmails: string[];
	/** Hosts alongside the requester; matched to users each time a conference starts, like the invitees. */
	hostEmails?: string[];
	title?: string;
	/** The profile that was picked, kept for the record: what it meant at booking time is copied onto the booking. */
	profile?: string;
	/** Absent on bookings made before profiles existed, which were all video. */
	callType?: ConferenceCallType;
	sipAlias?: string;
	/**
	 * Handed out with a dial-in booking, for guests who reach the conference without Rocket.Chat; every conference
	 * started from the booking takes it, so the one printed on the invitation keeps working.
	 */
	guestPin?: string;
	/** Created with the booking and shared by every conference started from it, so the conversation carries over. */
	discussionRid: IRoom['_id'];
	createdAt: Date;
}

export type ConferenceCallType = 'audio' | 'video';

/** A kind of conference somebody may book, as the add-in offers it. */
export type ConferenceSchedulingProfile = {
	id: string;
	name: string;
};

export type ConferenceSchedulingOptions = {
	canSchedule: boolean;
	/** Only the profiles this person may book. */
	profiles: ConferenceSchedulingProfile[];
};

/** An invitee whose address belongs to an active user, and who can therefore be made a host. */
export type ConferenceSchedulingParticipant = {
	/** As the invitee was given, so the add-in can match it back. */
	email: string;
	name: string;
	username: string;
};

export type ConferenceScheduleRequest = {
	invitees: string[];
	hosts: string[];
	profile: string;
	title?: string;
};

export type ScheduledConferenceInvitation = {
	url: string;
	scheduledConferenceId: IScheduledConference['_id'];
	/** Of the workspace's own address, port included, for building links that lead back to it. */
	hostname: string;
	sipAlias?: string;
	/** Present with `sipAlias`: whoever dials in as a guest needs it, as Rocket.Chat cannot fill it in for them. */
	guestPin?: string;
	/** How to join, as the workspace words it, ready to put in the invitation. */
	text: string;
};

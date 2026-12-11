import { Abac } from '@rocket.chat/core-services';
import type {
	XmppRemoteRefusal,
	XmppRemoteRefusalReason,
	XmppRemoteRoom,
	XmppRemoteRoomJoin,
	XmppRemoteRoomList,
	XmppUserSearchForm,
	XmppUserSearchResults,
} from '@rocket.chat/core-services';
import { isRoomXMPPRemoteMuc, isUserXMPPFederated } from '@rocket.chat/core-typings';
import type { IAbacAttributeDefinition, IUser } from '@rocket.chat/core-typings';
import type { Logger } from '@rocket.chat/logger';
import { Rooms, Subscriptions, Users } from '@rocket.chat/models';

import type { XMPPServer } from '../XMPPServer';
import { DomainNotAllowedError, ServerNotRunningError } from '../errors';
import { IqErrorResponse, IqTimeoutError } from '../iq/IqTracker';
import { RemoteDirectoryClient, describeRemoteRoom, isConference, isUserSearchService } from '../iq/remoteDirectory';
import type { UserSearchHit, UserSearchQuery } from '../iq/search';
import { isDomainAllowed, normalizeDomain, normalizeRoomJid } from '../jid/normalize';
import { awaitRemoteJoin } from '../muc/remoteJoin';
import { domainOfJid } from './helpers/jid';

/** How long a join by address may take, from the first request to the room's answer (fmn-spiral-6 remote-rooms R3) */
export const REMOTE_JOIN_TIMEOUT_MS = 30_000;

/** The mirror of a remote room a local user was made a member of, and whether making them one created it */
export type RemoteRoomMirror = { rid: string; name: string; created: boolean };

export type RemoteDirectoryDeps = {
	server: () => XMPPServer | undefined;
	/** The domains federation is limited to; empty allows any */
	allowList: () => string[];
	securityLabelsOn: () => boolean;
	clearanceOf: (domain: string) => Promise<IAbacAttributeDefinition[] | undefined>;
	/** The JID a local user acts under, or none */
	addressOf: (user: Pick<IUser, '_id' | 'username'>) => string | undefined;
	/** Makes the local user a member of the remote room's mirror, as an invitation does (remote-muc R1); none when no mirror can be */
	mirrorRemoteRoom: (roomJid: string, user: Pick<IUser, '_id' | 'username'>) => Promise<RemoteRoomMirror | undefined>;
	/** Takes the local user back out of a mirror, and deletes the mirror when making them a member created it */
	undoMirror: (mirror: RemoteRoomMirror, user: Pick<IUser, '_id' | 'username'>) => Promise<void>;
	/** Tells the mirror's members that the local user joined, once the remote room accepted them */
	announceJoin: (mirror: RemoteRoomMirror, user: Pick<IUser, '_id' | 'username'>) => Promise<void>;
	/** Joins a member's session, with `password` when given and otherwise the one kept for the room (R11) */
	joinRemoteMUC: (userId: string, rid: string, password?: string) => Promise<void>;
	/** Keeps the password a room accepted, for its members' later joins (R11) */
	keepRoomPassword: (rid: string, password: string) => Promise<void>;
	leaveRemoteMUC: (userId: string, rid: string) => Promise<void>;
	logger: Pick<Logger, 'warn' | 'error'>;
	joinTimeoutMs?: number;
	now?: () => number;
};

const refuse = (reason: XmppRemoteRefusalReason, condition?: string): XmppRemoteRefusal => ({
	ok: false,
	reason,
	...(condition && { condition }),
});

/** The refusal a room's error presence or IQ error stands for; `not-authorized` asks for a password, or a right one (R10) */
function refusalOfCondition(condition: string, passwordGiven = false): XmppRemoteRefusal {
	switch (condition) {
		case 'item-not-found':
			return refuse('not-found', condition);
		case 'not-authorized':
			return refuse(passwordGiven ? 'wrong-password' : 'password-required', condition);
		case 'remote-server-not-found':
		case 'remote-server-timeout':
			return refuse('unreachable', condition);
		default:
			return refuse('refused', condition);
	}
}

/** The refusal a failed request to another server stands for */
function refusalOfError(err: unknown): XmppRemoteRefusal {
	if (err instanceof IqErrorResponse) {
		return refusalOfCondition(err.condition);
	}
	if (err instanceof IqTimeoutError) {
		return refuse('timeout');
	}
	if (err instanceof DomainNotAllowedError) {
		return refuse('domain-not-allowed');
	}
	if (err instanceof ServerNotRunningError) {
		return refuse('federation-off');
	}
	return refuse('unreachable');
}

/** First name and the rest of a full name, as XEP-0055 results give them */
function splitName(name: string | undefined): Pick<UserSearchHit, 'first' | 'last'> {
	const [first, ...rest] = (name ?? '').trim().split(/\s+/);
	return { ...(first && { first }), ...(rest.length > 0 && { last: rest.join(' ') }) };
}

/** Finding and joining rooms and people on other servers, and the search other servers make of ours (fmn-spiral-6 remote-rooms) */
export class RemoteDirectory {
	constructor(private readonly deps: RemoteDirectoryDeps) {}

	private now(): number {
		return this.deps.now?.() ?? Date.now();
	}

	private clientOf(server: XMPPServer): RemoteDirectoryClient {
		return new RemoteDirectoryClient({
			requestIq: (iq, options) => server.requestIq(iq, options),
			from: server.domain,
			now: () => this.now(),
		});
	}

	/** Why `domain` may not be asked anything: our own, outside the allow list (R1) */
	private refusalOfDomain(server: XMPPServer, address: string): XmppRemoteRefusal | undefined {
		let domain: string;
		try {
			domain = normalizeDomain(address);
		} catch {
			return refuse('invalid-address');
		}
		if (domain === server.domain || domain === server.mucDomain) {
			return refuse('own-domain');
		}
		return isDomainAllowed(domain, this.deps.allowList()) ? undefined : refuse('domain-not-allowed');
	}

	/** The domain an address the user typed names, or none when it names no domain */
	private static domainOf(address: string): string | undefined {
		try {
			return address.includes('@') || address.includes('/') ? undefined : normalizeDomain(address);
		} catch {
			return undefined;
		}
	}

	/**
	 * Joins the local user into the room `address` names, with the room's password when it has one, mirroring it as an
	 * invitation does, and answers once the room has accepted or refused, or the time allowed has run out; a join that does
	 * not succeed leaves no mirror or member (R1 to R3, R10, R11).
	 */
	async joinRoom(userId: string, address: string, givenPassword?: string): Promise<XmppRemoteRoomJoin> {
		const password = givenPassword || undefined;
		const server = this.deps.server();
		if (!server?.isRunning) {
			return refuse('federation-off');
		}
		let roomJid: string;
		try {
			roomJid = normalizeRoomJid(address.trim());
		} catch {
			return refuse('invalid-address');
		}
		if (address.includes('/')) {
			return refuse('invalid-address');
		}
		const domain = domainOfJid(roomJid);
		const refusal = this.refusalOfDomain(server, domain);
		if (refusal) {
			return refusal;
		}

		const user = await Users.findOneById<Pick<IUser, '_id' | 'username' | 'xmppFederation'>>(userId, {
			projection: { _id: 1, username: 1, xmppFederation: 1 },
		});
		const localJid = user && !isUserXMPPFederated(user) ? this.deps.addressOf(user) : undefined;
		if (!user?.username || !localJid) {
			return refuse('refused', 'jid-malformed');
		}

		const mirrored = await Rooms.findOneByXMPPMucJid(roomJid, { projection: { _id: 1, name: 1, xmppFederation: 1 } });
		if (mirrored && !isRoomXMPPRemoteMuc(mirrored)) {
			return refuse('not-found');
		}
		if (mirrored && (await Subscriptions.findOneByRoomIdAndUserId(mirrored._id, userId, { projection: { _id: 1 } }))) {
			// A member who gives a password may be catching up with a room whose password changed (R13)
			if (password && !server.hasRemoteMucSession({ localJid, roomJid })) {
				return this.rejoinWithPassword(server, { userId, localJid, roomJid, rid: mirrored._id, name: mirrored.name ?? '', password });
			}
			// Sessions do not survive a restart, so being a member does not mean being in the room
			await this.deps
				.joinRemoteMUC(userId, mirrored._id)
				.catch((err) => this.deps.logger.warn({ msg: 'Failed to rejoin a remote room', err }));
			return { ok: true, rid: mirrored._id, name: mirrored.name ?? '', alreadyMember: true };
		}

		const deadline = this.now() + (this.deps.joinTimeoutMs ?? REMOTE_JOIN_TIMEOUT_MS);
		const roomRefusal = await this.refusalOfRoom(server, roomJid, deadline - this.now(), !!password);
		if (roomRefusal) {
			return roomRefusal;
		}

		const wait = awaitRemoteJoin(server, { localJid, roomJid, timeoutMs: Math.max(0, deadline - this.now()) });
		let mirror: RemoteRoomMirror | undefined;
		try {
			mirror = await this.deps.mirrorRemoteRoom(roomJid, user);
			if (!mirror) {
				wait.cancel();
				return refuse('not-found');
			}
			await this.deps.joinRemoteMUC(userId, mirror.rid, password);
		} catch (err) {
			wait.cancel();
			this.deps.logger.warn({ msg: 'Failed to join a remote room by its address', room: roomJid, err });
			if (mirror) {
				await this.undo(mirror, user);
			}
			return refusalOfError(err);
		}

		const outcome = await wait.outcome;
		if (outcome.joined) {
			if (password) {
				await this.keepPassword(mirror.rid, password);
			}
			await this.deps
				.announceJoin(mirror, user)
				.catch((err) => this.deps.logger.error({ msg: 'Failed to announce a join to a remote room', rid: mirror.rid, err }));
			return { ok: true, rid: mirror.rid, name: mirror.name, alreadyMember: false };
		}
		if ('timedOut' in outcome) {
			await this.deps.leaveRemoteMUC(userId, mirror.rid).catch(() => undefined);
		}
		await this.undo(mirror, user);
		return 'timedOut' in outcome ? refuse('timeout') : refusalOfCondition(outcome.condition, !!password);
	}

	/** Joins a member back into a room with the password they gave, keeping it once the room accepts it; their membership stays either way (R11, R13) */
	private async rejoinWithPassword(
		server: XMPPServer,
		{
			userId,
			localJid,
			roomJid,
			rid,
			name,
			password,
		}: { userId: string; localJid: string; roomJid: string; rid: string; name: string; password: string },
	): Promise<XmppRemoteRoomJoin> {
		const wait = awaitRemoteJoin(server, { localJid, roomJid, timeoutMs: this.deps.joinTimeoutMs ?? REMOTE_JOIN_TIMEOUT_MS });
		try {
			await this.deps.joinRemoteMUC(userId, rid, password);
		} catch (err) {
			wait.cancel();
			return refusalOfError(err);
		}
		const outcome = await wait.outcome;
		if (outcome.joined) {
			await this.keepPassword(rid, password);
			return { ok: true, rid, name, alreadyMember: true };
		}
		if ('timedOut' in outcome) {
			await this.deps.leaveRemoteMUC(userId, rid).catch(() => undefined);
			return refuse('timeout');
		}
		return refusalOfCondition(outcome.condition, true);
	}

	private async keepPassword(rid: string, password: string): Promise<void> {
		await this.deps
			.keepRoomPassword(rid, password)
			.catch((err) => this.deps.logger.error({ msg: 'Failed to keep the password of a remote room', rid, err }));
	}

	/**
	 * Why the room may not be joined, from what its disco#info says of it: not a room, a password the join does not carry, a
	 * label the domain is not cleared for (R1, R10)
	 */
	private async refusalOfRoom(
		server: XMPPServer,
		roomJid: string,
		timeoutMs: number,
		passwordGiven: boolean,
	): Promise<XmppRemoteRefusal | undefined> {
		let room;
		try {
			const info = await this.clientOf(server).discoInfo(roomJid, Math.max(1, timeoutMs));
			if (!isConference(info)) {
				return refuse('not-found');
			}
			room = describeRemoteRoom(info);
		} catch (err) {
			return refusalOfError(err);
		}
		if (room.passwordProtected && !passwordGiven) {
			return refuse('password-required');
		}
		if (this.deps.securityLabelsOn() && room.securityLabel) {
			const domain = domainOfJid(roomJid);
			const permitted = await Abac.permittedXmppPeers({
				label: room.securityLabel.toString(),
				peers: [{ domain, abacAttributes: await this.deps.clearanceOf(domain) }],
			}).catch((): string[] => []);
			if (!permitted.includes(domain)) {
				return refuse('not-cleared');
			}
		}
		return undefined;
	}

	private async undo(mirror: RemoteRoomMirror, user: Pick<IUser, '_id' | 'username'>): Promise<void> {
		await this.deps
			.undoMirror(mirror, user)
			.catch((err) =>
				this.deps.logger.error({ msg: 'Failed to remove what a refused join of a remote room left behind', rid: mirror.rid, err }),
			);
	}

	/**
	 * A page of the rooms of the conference service `address` names, or of the one its disco#items lists, each marked
	 * with its mirror when the user is in it (R4, R5).
	 */
	async browseRooms(userId: string, address: string, after?: string): Promise<XmppRemoteRoomList> {
		const server = this.deps.server();
		if (!server?.isRunning) {
			return refuse('federation-off');
		}
		const domain = RemoteDirectory.domainOf(address.trim());
		if (!domain) {
			return refuse('invalid-address');
		}
		const refusal = this.refusalOfDomain(server, domain);
		if (refusal) {
			return refusal;
		}
		try {
			const client = this.clientOf(server);
			const found = await client.findService(domain, isConference, (jid) => !this.refusalOfDomain(server, jid));
			if (!found) {
				return refuse('not-found');
			}
			const service = normalizeDomain(found.jid);
			const serviceRefusal = service === domain ? undefined : this.refusalOfDomain(server, service);
			if (serviceRefusal) {
				return serviceRefusal;
			}
			const page = await client.listRooms(service, after);
			const joined = await this.joinedMirrors(
				userId,
				page.rooms.map((room) => room.jid),
			);
			const rooms: XmppRemoteRoom[] = page.rooms.map(({ jid, name, info }) => ({
				jid,
				...((info?.name ?? name) && { name: info?.name ?? name }),
				...(info && {
					...(info.description && { description: info.description }),
					...(info.occupants !== undefined && { occupants: info.occupants }),
					membersOnly: info.membersOnly,
					passwordProtected: info.passwordProtected,
					moderated: info.moderated,
				}),
				...(joined.has(jid) && { joined: joined.get(jid) }),
			}));
			return { ok: true, service, rooms, ...(page.next && { next: page.next }), truncated: page.truncated };
		} catch (err) {
			return refusalOfError(err);
		}
	}

	/** The mirrors, by room JID, of the rooms among `roomJids` the user is a member of */
	private async joinedMirrors(userId: string, roomJids: string[]): Promise<Map<string, { rid: string; name: string }>> {
		if (!roomJids.length) {
			return new Map();
		}
		const mirrors = await Rooms.findByXMPPMucJids(roomJids, { projection: { _id: 1, name: 1, xmppFederation: 1 } }).toArray();
		const remote = mirrors.filter(isRoomXMPPRemoteMuc);
		const memberOf = new Set(
			(
				await Subscriptions.findByUserIdAndRoomIds(
					userId,
					remote.map((room) => room._id),
					{ projection: { rid: 1 } },
				).toArray()
			).map((subscription) => subscription.rid),
		);
		return new Map(
			remote.filter((room) => memberOf.has(room._id)).map((room) => [room.xmppFederation.muc, { rid: room._id, name: room.name ?? '' }]),
		);
	}

	/** The search service `address` names, itself or one its disco#items lists, once federation lets this server ask it (R6) */
	private async searchServiceOf(
		server: XMPPServer,
		client: RemoteDirectoryClient,
		address: string,
	): Promise<{ service: string } | XmppRemoteRefusal> {
		const domain = RemoteDirectory.domainOf(address.trim());
		if (!domain) {
			return refuse('invalid-address');
		}
		const refusal = this.refusalOfDomain(server, domain);
		if (refusal) {
			return refusal;
		}
		const found = await client.findService(domain, isUserSearchService, (jid) => !this.refusalOfDomain(server, jid));
		if (!found) {
			return refuse('no-search');
		}
		const service = normalizeDomain(found.jid);
		const serviceRefusal = service === domain ? undefined : this.refusalOfDomain(server, service);
		return serviceRefusal ?? { service };
	}

	/** The fields the user search of `address` offers (R6) */
	async userSearchForm(address: string): Promise<XmppUserSearchForm> {
		const server = this.deps.server();
		if (!server?.isRunning) {
			return refuse('federation-off');
		}
		try {
			const client = this.clientOf(server);
			const target = await this.searchServiceOf(server, client, address);
			if ('ok' in target) {
				return target;
			}
			const form = await client.searchForm(target.service);
			if (!form) {
				return refuse('no-search');
			}
			return { ok: true, service: target.service, ...(form.instructions && { instructions: form.instructions }), fields: form.fields };
		} catch (err) {
			return refusalOfError(err);
		}
	}

	/** The users the user search of `address` finds with `fields` (R6) */
	async searchUsers(address: string, fields: Record<string, string>): Promise<XmppUserSearchResults> {
		const server = this.deps.server();
		if (!server?.isRunning) {
			return refuse('federation-off');
		}
		try {
			const client = this.clientOf(server);
			const target = await this.searchServiceOf(server, client, address);
			if ('ok' in target) {
				return target;
			}
			const form = await client.searchForm(target.service);
			if (!form) {
				return refuse('no-search');
			}
			const { columns, items } = await client.search(target.service, form, fields);
			return { ok: true, service: target.service, columns, users: items };
		} catch (err) {
			return refusalOfError(err);
		}
	}

	/** The active human users of this server a remote search finds: JID, username and name, never an e-mail address (R7) */
	async searchLocalUsers({ query, limit }: { query: UserSearchQuery; limit: number }): Promise<UserSearchHit[]> {
		const users = await Users.findActiveLocalHumansByUsernameAndName<Pick<IUser, '_id' | 'username' | 'name'>>(
			{ username: query.nick, nameParts: [query.first, query.last].filter((part): part is string => !!part) },
			{ projection: { _id: 1, username: 1, name: 1 }, sort: { username: 1 }, limit },
		).toArray();
		return users.flatMap((user) => {
			const jid = user.username ? this.deps.addressOf(user) : undefined;
			return jid && user.username ? [{ jid, nick: user.username, ...splitName(user.name) }] : [];
		});
	}
}

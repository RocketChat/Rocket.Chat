import type Element from 'ltx/lib/Element';

import type { MucDelegates } from '../config';
import { buildAdminList, mayListRole, parseAdminQuery, roleChangeRefusal } from './admin';
import type { MucAdminChange, MucAdminItem, MucAdminError } from './admin';
import { buildArchiveFin, buildArchiveForm, buildArchiveResult, parseArchiveQuery } from './archive';
import { occupantIdOf } from './occupantId';
import { buildConfigForm, parseOwnerQuery } from './owner';
import type { MucRegistrationOutcome } from './register';
import { buildRegisterForm, buildRegistered, parseRegisterQuery } from './register';
import { roleOf, seesRealJids } from './standing';
import type { MucRoomSettings, MucStanding } from './standing';
import {
	buildConfigChangeMessage,
	buildGroupchatMessage,
	buildMediatedInvite,
	buildOccupantPresence,
	buildSubjectMessage,
	historyLimits,
	MUC_STATUS,
	parseJoinPresence,
	splitOccupantJid,
} from './stanzas';
import type { HistoryRequest, MucAffiliation, MucRole, MucStatusCode } from './stanzas';
import { xml } from '../xml/build';
import { parseReplaceId } from '../xml/correction';
import { buildStanzaError } from '../xml/errors';
import type { StanzaErrorType } from '../xml/errors';
import { NS_MAM } from '../xml/namespaces';
import { parseRetractId, RETRACTION_FALLBACK_BODY } from '../xml/retraction';
import { parseSecurityLabel } from '../xml/securityLabel';

export type MucOccupant = {
	nick: string;
	realJid: string;
	affiliation: MucAffiliation;
	role: MucRole;
	/** Local (Rocket.Chat) occupants receive copies as events, not stanzas. */
	isLocal: boolean;
};

type BroadcastMessage = {
	fromNick: string;
	body: string;
	id?: string;
	replaceId?: string;
	retractId?: string;
	securityLabel?: Element;
	stanzaId?: string;
};

export type MucRoomEvents = {
	occupantJoined: (occupant: MucOccupant) => void;
	occupantLeft: (occupant: MucOccupant, reason: 'left' | 'kicked') => void;
	message: (params: {
		fromNick: string;
		fromJid: string;
		body: string;
		id?: string;
		replaceId?: string;
		retractId?: string;
		securityLabel?: Element;
		raw: Element;
	}) => void;
};

export type MucRoomDeps = {
	/** Full room JID: `<localpart>@<mucSubdomain>.<domain>`. */
	roomJid: string;
	/** Gives each account the same occupant id here across restarts (XEP-0421); no ids are given without it */
	occupantIdSecret?: string;
	subject?: string;
	/** The XEP-0258 label sent with the subject */
	subjectLabel?: Element;
	settings?: MucRoomSettings;
	send: (stanza: Element) => void;
	emit: <K extends keyof MucRoomEvents>(event: K, ...args: Parameters<MucRoomEvents[K]>) => void;
	authorizeJoin?: MucDelegates['authorizeMucJoin'];
	authorizeMessage?: MucDelegates['authorizeMucMessage'];
	authorizeDelivery?: MucDelegates['authorizeLabelDelivery'];
	history?: MucDelegates['roomHistory'];
	archiveIdOf?: MucDelegates['archiveIdOf'];
	archive?: MucDelegates['queryRoomArchive'];
	/** Given only while remote users may administer the room (fmn-spiral-6 managed-rooms R9, R10) */
	administer?: MucDelegates['administerRoom'];
	listAffiliation?: MucDelegates['listRoomAffiliation'];
	changeSubject?: MucDelegates['changeRoomSubject'];
	roomConfiguration?: MucDelegates['roomConfiguration'];
	configure?: MucDelegates['configureRoom'];
	destroy?: MucDelegates['destroyRoom'];
	/** Given only while remote users may ask for membership (fmn-spiral-6 managed-rooms R12) */
	requestMembership?: MucDelegates['requestMembership'];
	cancelMembership?: MucDelegates['cancelMembership'];
	now?: () => Date;
	/** Whether labels are on; while they are off no reflected stanza carries one (security-labels R4). */
	securityLabelsOn?: () => boolean;
	/** How long to wait for a decision before refusing; default 10 s (security-labels R12). */
	decisionTimeoutMs?: number;
};

const DEFAULT_DECISION_TIMEOUT_MS = 10_000;

/** The answer `promise` gives within `ms`, or `fallback` when it gives none or fails. */
const within = <T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
	new Promise((resolve) => {
		const timer = setTimeout(() => resolve(fallback), ms);
		promise.then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			() => {
				clearTimeout(timer);
				resolve(fallback);
			},
		);
	});

/** The stanza error each join refusal is answered with (hosted-muc R4, fmn-spiral-6 managed-rooms R2) */
const JOIN_REFUSALS = {
	'members-only': 'registration-required',
	'not-authorized': 'not-authorized',
	'forbidden': 'forbidden',
	'banned': 'forbidden',
} as const;

/** The error type of each refusal an admin request can get; any other is `cancel` (RFC 6120 §8.3.2) */
const ADMIN_ERROR_TYPES: Partial<Record<string, StanzaErrorType>> = {
	'bad-request': 'modify',
	'not-acceptable': 'modify',
	'forbidden': 'auth',
};

const domainOf = (jid: string): string => jid.split('/')[0].split('@').pop() ?? '';

/** A hosted room (XEP-0045 subset): who is in it and what each occupant receives. */
export class MucRoom {
	private readonly occupants = new Map<string, MucOccupant>();

	private subject: string;

	private subjectLabel: Element | undefined;

	private settings: MucRoomSettings;

	/** Messages are reflected one at a time, in the order they arrived (security-labels R12) */
	private reflecting: Promise<void> = Promise.resolve();

	constructor(private readonly deps: MucRoomDeps) {
		this.subject = deps.subject ?? '';
		this.subjectLabel = deps.subjectLabel;
		this.settings = { ...deps.settings };
	}

	get currentSettings(): MucRoomSettings {
		return this.settings;
	}

	/** Takes the room's type as its Rocket.Chat settings give it (fmn-spiral-6 managed-rooms R1, R4) */
	configure(settings: MucRoomSettings): void {
		const nonAnonymousBefore = this.settings.whois !== 'moderators';
		this.settings = { ...settings };
		const nonAnonymous = this.settings.whois !== 'moderators';
		if (nonAnonymous !== nonAnonymousBefore) {
			this.announceWhoSeesRealJids(nonAnonymous);
		}
	}

	/** Tells each remote occupant who now sees real JIDs, and shows them every other occupant as the new setting allows (R4) */
	private announceWhoSeesRealJids(nonAnonymous: boolean): void {
		const statusCodes = [nonAnonymous ? MUC_STATUS.nowNonAnonymous : MUC_STATUS.nowSemiAnonymous];
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(buildConfigChangeMessage({ roomJid: this.roomJid, to: recipient.realJid, statusCodes }));
			for (const occupant of this.occupants.values()) {
				if (occupant !== recipient) {
					this.deps.send(this.presenceFor(occupant, recipient));
				}
			}
		}
	}

	get roomJid(): string {
		return this.deps.roomJid;
	}

	get currentSubject(): string {
		return this.subject;
	}

	/** Whether the subject is sent with a security label, so only cleared occupants may read it */
	get hasSubjectLabel(): boolean {
		return this.subjectLabel !== undefined;
	}

	/** Takes a new subject, and the label it is sent with, and tells the occupants already in the room when either differs. */
	setSubject(subject: string, securityLabel?: Element): Promise<void> {
		if (subject === this.subject && securityLabel?.toString() === this.subjectLabel?.toString()) {
			return Promise.resolve();
		}
		this.subject = subject;
		this.subjectLabel = securityLabel;
		return this.inTurn(async () => {
			const label = this.carriedLabel(securityLabel);
			for (const recipient of await this.recipientsFor(label)) {
				this.deps.send(buildSubjectMessage({ roomJid: this.roomJid, to: recipient.realJid, subject, securityLabel: label }));
			}
		});
	}

	get roomId(): string {
		return this.deps.roomJid.split('@')[0];
	}

	listOccupants(): MucOccupant[] {
		return [...this.occupants.values()];
	}

	findOccupantByJid(bareJid: string): MucOccupant | undefined {
		return [...this.occupants.values()].find((occupant) => occupant.realJid.split('/')[0] === bareJid);
	}

	addLocalOccupant(params: { nick: string; realJid: string } & Partial<MucStanding>): void {
		const standing = { affiliation: params.affiliation ?? 'member', voice: params.voice };
		const occupant: MucOccupant = { nick: params.nick, realJid: params.realJid, ...standing, role: roleOf(standing), isLocal: true };
		this.occupants.set(params.nick, occupant);
		this.broadcastPresence(occupant);
	}

	/** Applies an occupant's standing as Rocket.Chat now gives it, and tells the remote occupants when it changed (R7) */
	updateStanding(bareJid: string, standing: MucStanding): void {
		const occupant = this.findOccupantByJid(bareJid);
		const role = roleOf(standing);
		if (!occupant || (occupant.role === role && occupant.affiliation === standing.affiliation)) {
			return;
		}
		const sawRealJids = seesRealJids(this.settings.whois, occupant.role);
		occupant.affiliation = standing.affiliation;
		occupant.role = role;
		this.broadcastPresence(occupant);
		if (occupant.isLocal) {
			return;
		}
		this.deps.send(this.presenceFor(occupant, occupant, { statusCodes: [MUC_STATUS.selfPresence] }));
		// A new moderator of a semi-anonymous room learns the real JIDs it could not see before (R4)
		if (!sawRealJids && seesRealJids(this.settings.whois, role)) {
			for (const other of this.occupants.values()) {
				if (other !== occupant) {
					this.deps.send(this.presenceFor(other, occupant));
				}
			}
		}
	}

	invite(params: { inviteeJid: string; inviterJid: string; reason?: string; password?: string }): void {
		this.deps.send(
			buildMediatedInvite({
				roomJid: this.roomJid,
				inviterJid: params.inviterJid,
				to: params.inviteeJid,
				reason: params.reason,
				password: params.password,
			}),
		);
	}

	removeLocalOccupant(nick: string): void {
		const occupant = this.occupants.get(nick);
		if (occupant) {
			this.occupants.delete(nick);
			this.broadcastPresence(occupant, 'unavailable');
		}
	}

	async handleJoin(presence: Element): Promise<void> {
		const parsed = parseJoinPresence(presence);
		const realJid = presence.attrs.from;
		if (!parsed || !realJid) {
			return;
		}

		const nickHeldByAnother = () => {
			const holder = this.occupants.get(parsed.nick);
			return holder !== undefined && holder.realJid !== realJid;
		};
		if (nickHeldByAnother()) {
			this.deps.send(buildStanzaError(presence, 'conflict', 'cancel'));
			return;
		}

		let standing: MucStanding = { affiliation: 'none' };
		if (this.deps.authorizeJoin) {
			const decision = await this.deps.authorizeJoin({
				roomId: this.roomId,
				occupantJid: realJid,
				nick: parsed.nick,
				...(parsed.password !== undefined && { password: parsed.password }),
			});
			if (!decision.allow) {
				this.deps.send(buildStanzaError(presence, JOIN_REFUSALS[decision.reason], 'auth'));
				return;
			}
			// Another join may have taken the nick while this one was being authorized
			if (nickHeldByAnother()) {
				this.deps.send(buildStanzaError(presence, 'conflict', 'cancel'));
				return;
			}
			standing = { affiliation: decision.affiliation ?? standing.affiliation, voice: decision.voice };
		}

		const occupant: MucOccupant = { nick: parsed.nick, realJid, ...standing, role: roleOf(standing), isLocal: false };

		// XEP-0045 §7.2.2: the newcomer gets every occupant's presence before its own self-presence
		for (const other of this.occupants.values()) {
			if (other.nick !== occupant.nick) {
				this.deps.send(this.presenceFor(other, occupant));
			}
		}

		this.occupants.set(parsed.nick, occupant);
		this.broadcastPresence(occupant);

		// Never 201: the room is always created on the Rocket.Chat side before anyone can join,
		// and 201 would send clients into the room-configuration flow. Every room is logged, so every
		// newcomer is told with 170 (fmn-spiral-6 logged-room R1); 100 tells them everyone sees their real JID (managed-rooms R4).
		const nonAnonymous = this.settings.whois !== 'moderators';
		this.deps.send(
			this.presenceFor(occupant, occupant, {
				statusCodes: [...(nonAnonymous ? [MUC_STATUS.nonAnonymous] : []), MUC_STATUS.selfPresence, MUC_STATUS.logged],
			}),
		);

		await this.sendHistory(occupant, parsed.history);
		this.deps.send(await this.subjectFor(occupant));

		this.deps.emit('occupantJoined', occupant);
	}

	handleLeave(presence: Element): void {
		const [, nick] = splitOccupantJid(presence.attrs.to ?? '');
		const occupant = nick && this.occupants.get(nick);
		if (!occupant || occupant.realJid !== presence.attrs.from) {
			return;
		}
		this.occupants.delete(occupant.nick);
		this.broadcastPresence(occupant, 'unavailable');
		this.deps.emit('occupantLeft', occupant, 'left');
	}

	/** Answers a client's ping to its own occupant JID: only an occupant is told it is still in the room (XEP-0410). */
	answerSelfPing(iq: Element): Element {
		const from = iq.attrs.from ?? '';
		const joined = [...this.occupants.values()].some((occupant) => occupant.realJid === from);
		return joined
			? xml('iq', { type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: from })
			: buildStanzaError(iq, 'not-acceptable', 'modify', 'You are not in this room');
	}

	/** Reflects a remote occupant's message once it is accepted, after every message that arrived before it. */
	handleGroupchatMessage(message: Element): Promise<void> {
		return this.inTurn(() => this.reflectOccupantMessage(message));
	}

	private async reflectOccupantMessage(message: Element): Promise<void> {
		// A participant addresses the room with their real JID as `from`; identify the occupant by it.
		const from = message.attrs.from ?? '';
		const body = message.getChildText('body');
		const retractId = parseRetractId(message);
		const occupant = [...this.occupants.values()].find((o) => o.realJid === from);
		const subject = message.getChild('subject');
		if (occupant && !body && !retractId && subject) {
			return this.changeSubject(occupant, message, subject.getText());
		}
		if (!occupant) {
			// A client that lost its place, through a restart here or a dropped link, learns it must join again (XEP-0045 §7.4)
			if (body || retractId) {
				this.deps.send(buildStanzaError(message, 'not-acceptable', 'modify', 'You are not in this room'));
			}
			return;
		}
		if (!body && !retractId) {
			return;
		}
		if (occupant.role === 'visitor') {
			this.deps.send(buildStanzaError(message, 'forbidden', 'auth', 'You have no voice in this room'));
			return;
		}

		let decidedLabel: Element | undefined;
		if (this.deps.authorizeMessage) {
			const decision = await within(
				this.deps.authorizeMessage({ roomId: this.roomId, occupantJid: occupant.realJid, message }),
				this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
				{ accept: false, condition: 'policy-violation' } as const,
			);
			if (!decision.accept) {
				this.deps.send(buildStanzaError(message, decision.condition, 'modify'));
				return;
			}
			decidedLabel = decision.securityLabel;
		}

		const replaceId = parseReplaceId(message);
		const securityLabel = parseSecurityLabel(message)?.label ?? decidedLabel;
		// Only a new message gets an archive id; a correction or retraction refers to one
		const stanzaId = replaceId || retractId ? undefined : await this.archiveIdOf(occupant, message.attrs.id);
		const text = body ?? RETRACTION_FALLBACK_BODY;
		await this.broadcastMessage({
			fromNick: occupant.nick,
			body: text,
			id: message.attrs.id,
			replaceId,
			retractId,
			securityLabel,
			stanzaId,
		});
		this.deps.emit('message', {
			fromNick: occupant.nick,
			fromJid: occupant.realJid,
			body: text,
			id: message.attrs.id,
			replaceId,
			retractId,
			securityLabel,
			raw: message,
		});
	}

	/** Broadcasts a message authored on the Rocket.Chat side into the room, in turn with the occupants' messages. */
	broadcastFromLocal(message: Omit<BroadcastMessage, 'stanzaId'>): Promise<void> {
		// A Rocket.Chat message leaves with its `_id` as its id, which is also its archive id; a correction has none (ADR 0016)
		return this.inTurn(() =>
			this.broadcastMessage({ ...message, stanzaId: message.replaceId || message.retractId ? undefined : message.id }),
		);
	}

	/** Removes an occupant, telling everyone why: kicked (307) or banned (301) */
	kick(nick: string, _reason?: string, status: MucStatusCode = MUC_STATUS.kicked): void {
		const occupant = this.occupants.get(nick);
		if (!occupant) {
			return;
		}
		const notice = (recipient: MucOccupant, statusCodes: MucStatusCode[]) =>
			this.presenceFor(occupant, recipient, { type: 'unavailable', statusCodes });

		if (!occupant.isLocal) {
			this.deps.send(notice(occupant, [status, MUC_STATUS.selfPresence]));
		}
		this.occupants.delete(nick);
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(notice(recipient, [status]));
		}
		this.deps.emit('occupantLeft', occupant, 'kicked');
	}

	/** Closes the room: every remote occupant is told it is gone, and nobody is left in it (XEP-0045 §10.9) */
	close(reason?: string): void {
		for (const occupant of this.remoteOccupants()) {
			this.deps.send(
				buildOccupantPresence({
					roomJid: this.roomJid,
					nick: occupant.nick,
					to: occupant.realJid,
					affiliation: 'none',
					role: occupant.role,
					type: 'unavailable',
					statusCodes: [MUC_STATUS.selfPresence],
					destroyed: { reason },
				}),
			);
		}
		this.occupants.clear();
	}

	/**
	 * Answers an admin request: a change to occupants' roles or users' affiliations, made in Rocket.Chat as the requester,
	 * or one of the room's lists (fmn-spiral-6 managed-rooms R9). Changes are made in order; the first refused one answers.
	 */
	async answerAdminQuery(iq: Element): Promise<Element> {
		const { administer, listAffiliation } = this.deps;
		const requesterJid = iq.attrs.from;
		if (!administer || !listAffiliation || !requesterJid) {
			return buildStanzaError(iq, 'service-unavailable', 'cancel');
		}
		const request = parseAdminQuery(iq);
		if ('condition' in request) {
			return this.adminError(iq, request);
		}
		const requester = this.findOccupantByJid(requesterJid.split('/')[0]);
		const timeoutMs = this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS;

		if (request.kind === 'list') {
			if (request.role) {
				if (!mayListRole(requester, request.role)) {
					return this.adminError(iq, { condition: 'forbidden' });
				}
				const holders = [...this.occupants.values()].filter(({ role }) => role === request.role);
				return buildAdminList(iq, holders);
			}
			const list = await within(
				listAffiliation({ roomId: this.roomId, requesterJid, affiliation: request.affiliation ?? 'member' }),
				timeoutMs,
				undefined,
			);
			if (!list) {
				return buildStanzaError(iq, 'internal-server-error', 'wait');
			}
			return list.allowed ? buildAdminList(iq, list.items) : this.adminError(iq, list);
		}

		for (const item of request.items) {
			const change = this.adminChangeOf(item, requester);
			if ('condition' in change) {
				return this.adminError(iq, change);
			}
			const outcome = await within(administer({ roomId: this.roomId, requesterJid, change }), timeoutMs, {
				ok: false,
				condition: 'internal-server-error',
			} as const);
			if (!outcome.ok) {
				return buildStanzaError(iq, outcome.condition, outcome.condition === 'internal-server-error' ? 'wait' : 'cancel');
			}
			// A banned occupant leaves at once, whatever else Rocket.Chat does about the ban
			const banned = 'affiliation' in change && change.affiliation === 'outcast' && this.findOccupantByJid(change.targetJid);
			if (banned) {
				this.kick(banned.nick, change.reason, MUC_STATUS.banned);
			}
		}
		return xml('iq', { type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from });
	}

	/**
	 * Answers an owner request: the configuration form, a submitted form made in Rocket.Chat as the owner, or the room's
	 * destruction, which deletes the Rocket.Chat room (fmn-spiral-6 managed-rooms R11)
	 */
	async answerOwnerQuery(iq: Element): Promise<Element> {
		const { roomConfiguration, configure, destroy } = this.deps;
		const requesterJid = iq.attrs.from;
		if (!roomConfiguration || !configure || !destroy || !requesterJid) {
			return buildStanzaError(iq, 'service-unavailable', 'cancel');
		}
		const request = parseOwnerQuery(iq);
		if ('condition' in request) {
			return this.adminError(iq, request);
		}
		const timeoutMs = this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS;
		const done = xml('iq', { type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from });

		if (request.kind === 'cancel') {
			return done;
		}
		if (request.kind === 'form') {
			const answer = await within(roomConfiguration({ roomId: this.roomId, requesterJid }), timeoutMs, undefined);
			if (!answer) {
				return buildStanzaError(iq, 'internal-server-error', 'wait');
			}
			return answer.allowed ? buildConfigForm(iq, answer.config) : this.adminError(iq, answer);
		}
		const outcome = await within(
			request.kind === 'destroy'
				? destroy({ roomId: this.roomId, requesterJid, ...(request.reason !== undefined && { reason: request.reason }) })
				: configure({ roomId: this.roomId, requesterJid, change: request.change }),
			timeoutMs,
			{ ok: false, condition: 'internal-server-error' } as const,
		);
		if (!outcome.ok) {
			return outcome.condition === 'internal-server-error' ? buildStanzaError(iq, outcome.condition, 'wait') : this.adminError(iq, outcome);
		}
		return done;
	}

	/**
	 * Answers a membership request (XEP-0045 §7.10): the form, or a submitted form handed to the room's owners, after which the
	 * user is told it was received; a member is told they are registered already (fmn-spiral-6 managed-rooms R12)
	 */
	async answerRegisterQuery(iq: Element): Promise<Element> {
		const { requestMembership, cancelMembership } = this.deps;
		const requesterJid = iq.attrs.from;
		const request = requesterJid ? parseRegisterQuery(iq) : undefined;
		const isRemoval = !!request && !('condition' in request) && request.kind === 'remove';
		// Registration is room administration; giving up a membership is not, and stays open without it
		if (!request || !requesterJid || (isRemoval ? !cancelMembership : !requestMembership)) {
			return buildStanzaError(iq, 'service-unavailable', 'cancel');
		}
		if ('condition' in request) {
			return this.adminError(iq, request);
		}
		const done = xml('iq', { type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from });
		if (request.kind === 'cancel') {
			return done;
		}
		const asked: Promise<MucRegistrationOutcome> | undefined =
			request.kind === 'remove'
				? cancelMembership?.({ roomId: this.roomId, requesterJid })
				: requestMembership?.({
						roomId: this.roomId,
						requesterJid,
						...(request.kind === 'submit' && { registration: request.registration }),
					});
		const outcome = await within(
			asked ?? Promise.resolve<MucRegistrationOutcome>({ ok: false, condition: 'internal-server-error' }),
			this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
			{ ok: false, condition: 'internal-server-error' } as const,
		);
		if (!outcome.ok && outcome.condition === 'conflict' && request.kind === 'form') {
			return buildRegistered(iq);
		}
		if (!outcome.ok) {
			return buildStanzaError(
				iq,
				outcome.condition,
				outcome.condition === 'internal-server-error' ? 'wait' : (ADMIN_ERROR_TYPES[outcome.condition] ?? 'cancel'),
			);
		}
		return request.kind === 'form' ? buildRegisterForm(iq) : done;
	}

	/** The change an admin item asks for, once the rank rules allow it: role items name an occupant, affiliation items a user (R9) */
	private adminChangeOf(item: MucAdminItem, requester: MucOccupant | undefined): MucAdminChange | MucAdminError {
		const named = item.nick === undefined ? undefined : this.occupants.get(item.nick);
		const reason = item.reason === undefined ? {} : { reason: item.reason };
		if (item.role) {
			if (!named) {
				return { condition: 'item-not-found', text: 'No occupant has this nick' };
			}
			const refusal = roleChangeRefusal(requester, named, item.role);
			if (refusal) {
				return { condition: refusal };
			}
			const targetJid = named.realJid.split('/')[0];
			if (item.role === 'none') {
				return { targetJid, kick: true, ...reason };
			}
			if (item.role === 'moderator') {
				return { targetJid, moderator: true, ...reason };
			}
			return { targetJid, voice: item.role === 'participant', ...reason };
		}
		const targetJid = item.jid?.split('/')[0] ?? named?.realJid.split('/')[0];
		if (!targetJid) {
			return { condition: 'bad-request', text: 'An affiliation is given to a JID' };
		}
		return { targetJid, affiliation: item.affiliation ?? 'none', ...reason };
	}

	private adminError(iq: Element, error: { condition: string; text?: string }): Element {
		return buildStanzaError(iq, error.condition, ADMIN_ERROR_TYPES[error.condition] ?? 'cancel', error.text);
	}

	/** Makes a moderator's subject the room's topic in Rocket.Chat, which then sends it to everyone; anyone else is refused (R10) */
	private async changeSubject(occupant: MucOccupant, message: Element, subject: string): Promise<void> {
		const accepted =
			occupant.role === 'moderator' &&
			!!this.deps.changeSubject &&
			(await within(
				this.deps.changeSubject({ roomId: this.roomId, requesterJid: occupant.realJid, subject }),
				this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
				false,
			));
		if (!accepted) {
			this.deps.send(buildStanzaError(message, 'forbidden', 'auth', 'The room does not let you change its subject'));
		}
	}

	private broadcastPresence(occupant: MucOccupant, type?: 'unavailable'): void {
		for (const recipient of this.remoteOccupants()) {
			if (recipient.nick !== occupant.nick) {
				this.deps.send(this.presenceFor(occupant, recipient, { type }));
			}
		}
	}

	/** `occupant`'s presence as `recipient` receives it: with the real JID only when the room shows it to them (R4) */
	private presenceFor(
		occupant: MucOccupant,
		recipient: MucOccupant,
		extra: { type?: 'unavailable'; statusCodes?: MucStatusCode[] } = {},
	): Element {
		const showsRealJid = occupant === recipient || seesRealJids(this.settings.whois, recipient.role);
		return buildOccupantPresence({
			roomJid: this.roomJid,
			nick: occupant.nick,
			to: recipient.realJid,
			realJid: showsRealJid ? occupant.realJid : undefined,
			affiliation: occupant.affiliation,
			role: occupant.role,
			occupantId: this.occupantIdOf(occupant.realJid),
			...extra,
		});
	}

	/** The XEP-0421 id this room gives `realJid`'s account (fmn-spiral-6 occupant-id R2) */
	private occupantIdOf(realJid: string | undefined): string | undefined {
		return realJid && this.deps.occupantIdSecret ? occupantIdOf(this.deps.occupantIdSecret, this.roomJid, realJid) : undefined;
	}

	private async broadcastMessage(message: BroadcastMessage): Promise<void> {
		const securityLabel = this.carriedLabel(message.securityLabel);
		const occupantId = this.occupantIdOf(this.occupants.get(message.fromNick)?.realJid);
		for (const recipient of await this.recipientsFor(securityLabel)) {
			this.deps.send(buildGroupchatMessage({ ...message, securityLabel, occupantId, roomJid: this.roomJid, to: recipient.realJid }));
		}
	}

	/** The id the archive will keep a remote occupant's message under, when the integration layer can tell it in time */
	private async archiveIdOf(occupant: MucOccupant, id: string | undefined): Promise<string | undefined> {
		if (!this.deps.archiveIdOf) {
			return undefined;
		}
		return within(
			this.deps.archiveIdOf({ roomId: this.roomId, occupantJid: occupant.realJid, id }),
			this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
			undefined,
		);
	}

	/**
	 * Replays the room's latest messages to a joiner, oldest first, each with its original time and archive id
	 * (fmn-spiral-6 history R2, R3). A message whose label the joiner's domain is not cleared for is left out (R4).
	 */
	private async sendHistory(occupant: MucOccupant, request: HistoryRequest | undefined): Promise<void> {
		const { limit, since, maxchars } = historyLimits(request, this.deps.now?.() ?? new Date());
		if (!this.deps.history || limit === 0) {
			return;
		}
		const messages = await within(
			this.deps.history({ roomId: this.roomId, occupantJid: occupant.realJid, limit, ...(since && { since }) }),
			this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
			[],
		);

		const cleared = this.clearanceCache(occupant.realJid);

		const stanzas: Element[] = [];
		for (const message of messages.slice(-limit)) {
			const securityLabel = this.carriedLabel(message.securityLabel);
			if (securityLabel && !(await cleared(securityLabel))) {
				continue;
			}
			stanzas.push(
				buildGroupchatMessage({
					roomJid: this.roomJid,
					to: occupant.realJid,
					fromNick: message.nick,
					body: message.body,
					securityLabel,
					stanzaId: message.id,
					delayedAt: message.ts,
					occupantId: this.occupantIdOf(message.authorJid),
				}),
			);
		}

		// XEP-0045 §7.2.14: `maxchars` counts the whole stanzas, so the oldest go first until the rest fit
		let total = stanzas.reduce((sum, stanza) => sum + stanza.toString().length, 0);
		while (maxchars !== undefined && total > maxchars && stanzas.length) {
			total -= (stanzas.shift() as Element).toString().length;
		}
		for (const stanza of stanzas) {
			this.deps.send(stanza);
		}
	}

	/**
	 * Answers an archive query with the page it asks for, one result per message, oldest first (fmn-spiral-6 history R5).
	 * A message whose label the requester's server is not cleared for is left out (R7).
	 */
	async answerArchiveQuery(iq: Element): Promise<Element> {
		const query = iq.getChild('query', NS_MAM);
		const requesterJid = iq.attrs.from;
		if (!query || !requesterJid) {
			return buildStanzaError(iq, 'bad-request', 'modify');
		}
		if (iq.attrs.type === 'get') {
			return buildArchiveForm(iq);
		}
		if (!this.deps.archive) {
			return buildStanzaError(iq, 'service-unavailable', 'cancel');
		}
		const parsed = parseArchiveQuery(query);
		if ('condition' in parsed) {
			return buildStanzaError(iq, parsed.condition, parsed.condition === 'bad-request' ? 'modify' : 'cancel', parsed.text);
		}

		const { queryId, ...request } = parsed;
		const page = await within(
			this.deps.archive({ roomId: this.roomId, requesterJid, ...request }),
			this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
			undefined,
		);
		if (!page) {
			return buildStanzaError(iq, 'internal-server-error', 'wait');
		}
		if (!page.allowed) {
			return buildStanzaError(iq, page.condition, page.condition === 'forbidden' ? 'auth' : 'cancel');
		}

		const cleared = this.clearanceCache(requesterJid);
		const sent = [];
		for (const message of page.messages) {
			const securityLabel = this.carriedLabel(message.securityLabel);
			if (securityLabel && !(await cleared(securityLabel))) {
				continue;
			}
			this.deps.send(
				buildArchiveResult({ roomJid: this.roomJid, to: requesterJid, queryId, message, securityLabel, occupantId: this.occupantIdOf(message.authorJid) }),
			);
			sent.push(message);
		}
		return buildArchiveFin(iq, sent, page.complete);
	}

	/** Decides each distinct label once for the server of `jid` */
	private clearanceCache(jid: string): (securityLabel: Element) => Promise<boolean> {
		const decisions = new Map<string, Promise<boolean>>();
		return (securityLabel) => {
			const key = securityLabel.toString();
			let decision = decisions.get(key);
			if (!decision) {
				decision = this.isCleared(jid, securityLabel);
				decisions.set(key, decision);
			}
			return decision;
		};
	}

	/** Whether the server of `jid` may receive a stanza carrying `securityLabel` (security-labels R13) */
	private async isCleared(jid: string, securityLabel: Element): Promise<boolean> {
		if (!this.deps.authorizeDelivery) {
			return true;
		}
		const domain = domainOf(jid);
		const permitted = await within(
			this.deps.authorizeDelivery({ roomId: this.roomId, securityLabel, domains: [domain] }),
			this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
			[],
		);
		return permitted.includes(domain);
	}

	private inTurn(task: () => Promise<void>): Promise<void> {
		const run = this.reflecting.then(task);
		this.reflecting = run.catch(() => undefined);
		return run;
	}

	/** The label a reflected stanza carries: none while labels are off (security-labels R4). */
	private carriedLabel(securityLabel: Element | undefined): Element | undefined {
		return securityLabel && this.deps.securityLabelsOn?.() ? securityLabel : undefined;
	}

	/** The remote occupants a stanza carrying `securityLabel` may reach: those whose domain is cleared for it (security-labels R13). */
	private async recipientsFor(securityLabel: Element | undefined): Promise<MucOccupant[]> {
		const recipients = this.remoteOccupants();
		if (!securityLabel || !this.deps.authorizeDelivery || !recipients.length) {
			return recipients;
		}
		const domains = [...new Set(recipients.map(({ realJid }) => domainOf(realJid)))];
		const permitted = new Set(
			await within(
				this.deps.authorizeDelivery({ roomId: this.roomId, securityLabel, domains }),
				this.deps.decisionTimeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS,
				[],
			),
		);
		return recipients.filter(({ realJid }) => permitted.has(domainOf(realJid)));
	}

	/** The subject that closes a join: empty and unlabelled for an occupant whose domain is not cleared for its label (security-labels R15). */
	private async subjectFor(occupant: MucOccupant): Promise<Element> {
		const securityLabel = this.carriedLabel(this.subjectLabel);
		const cleared = !securityLabel || (await this.recipientsFor(securityLabel)).some(({ nick }) => nick === occupant.nick);
		return buildSubjectMessage({
			roomJid: this.roomJid,
			to: occupant.realJid,
			subject: cleared ? this.subject : '',
			securityLabel: cleared ? securityLabel : undefined,
		});
	}

	private remoteOccupants(): MucOccupant[] {
		return [...this.occupants.values()].filter((occupant) => !occupant.isLocal);
	}
}

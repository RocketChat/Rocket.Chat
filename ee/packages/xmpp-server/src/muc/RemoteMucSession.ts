import type Element from 'ltx/lib/Element';

import type { MucRemoteOccupant } from '../events';
import { MUC_STATUS, splitOccupantJid } from './stanzas';
import { normalizeRoomJid } from '../jid/normalize';
import { LOCAL_USER_RESOURCE } from '../jid/resource';
import { xml } from '../xml/build';
import { buildReplace, parseReplaceId } from '../xml/correction';
import { NS_MUC, NS_MUC_USER, NS_OCCUPANT_ID, NS_SID } from '../xml/namespaces';
import { buildRetraction, parseRetractId } from '../xml/retraction';
import { parseSecurityLabel, securityLabelChildren } from '../xml/securityLabel';

export type RemoteMucSessionState = 'joining' | 'joined' | 'leaving' | 'closed';

export type RemoteMucSessionDeps = {
	/** Remote room JID: `room@conference.remote.tld`. */
	roomJid: string;
	localBareJid: string;
	nick: string;
	/** Caps the discussion history the room replays on join; omitted leaves it to the room's default. */
	maxHistoryStanzas?: number;
	/** The room's password, given with every join of this session (fmn-spiral-6 remote-rooms R10) */
	password?: string;
	send: (stanza: Element) => Promise<void>;
	onJoined: (occupants: MucRemoteOccupant[]) => void;
	onJoinFailed: (condition: string) => void;
	onOccupantJoined: (occupant: MucRemoteOccupant) => void;
	onOccupantLeft: (nick: string) => void;
	onMessage: (params: {
		fromNick: string;
		body: string;
		id?: string;
		originId?: string;
		senderId?: string;
		occupantId?: string;
		replaceId?: string;
		retractId?: string;
		securityLabel?: Element;
		raw: Element;
	}) => void;
	/** The room stamped its archive id on a message this session sent, which is the id a retraction of it must name */
	onOwnMessageArchived?: (params: { id: string; stanzaId: string }) => void;
};

/** The client side of joining a MUC hosted on a remote server, on behalf of a local Rocket.Chat user. */
export class RemoteMucSession {
	state: RemoteMucSessionState = 'closed';

	private readonly occupants = new Map<string, MucRemoteOccupant>();

	constructor(private readonly deps: RemoteMucSessionDeps) {}

	get roomJid(): string {
		return this.deps.roomJid;
	}

	/** The nick this session's local user holds in the room */
	get nick(): string {
		return this.deps.nick;
	}

	/** The real JID the room disclosed for the occupant now holding `nick`, if it disclosed one to this session. */
	realJidOf(nick: string): string | undefined {
		return this.occupants.get(nick)?.jid;
	}

	private get occupantJid(): string {
		return `${this.deps.localBareJid}/${LOCAL_USER_RESOURCE}`;
	}

	async join(): Promise<void> {
		this.state = 'joining';
		const { maxHistoryStanzas, password } = this.deps;
		const history = maxHistoryStanzas === undefined ? undefined : xml('history', { maxstanzas: String(maxHistoryStanzas) });
		const secret = password === undefined ? undefined : xml('password', {}, password);
		await this.deps.send(
			xml(
				'presence',
				{ from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}` },
				xml('x', { xmlns: NS_MUC }, history, secret),
			),
		);
	}

	async leave(): Promise<void> {
		this.state = 'leaving';
		await this.deps.send(xml('presence', { from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}`, type: 'unavailable' }));
		this.state = 'closed';
	}

	async sendMessage(params: { body: string; id?: string; replaceId?: string; retractId?: string; securityLabel?: Element }): Promise<void> {
		await this.deps.send(
			xml(
				'message',
				{ from: this.occupantJid, to: this.deps.roomJid, type: 'groupchat', id: params.id },
				xml('body', {}, params.body),
				buildReplace(params.replaceId),
				buildRetraction(params.retractId),
				securityLabelChildren(params.securityLabel),
			),
		);
	}

	handlePresence(presence: Element): void {
		const [roomJid, nick] = splitOccupantJid(presence.attrs.from ?? '');
		if (roomJid !== this.deps.roomJid || !nick) {
			return;
		}

		if (presence.attrs.type === 'error') {
			if (this.state === 'joining') {
				this.state = 'closed';
				this.deps.onJoinFailed(presence.getChild('error')?.getChildElements()[0]?.name ?? 'unknown');
			}
			return;
		}

		const userX = presence.getChild('x', NS_MUC_USER);
		const item = userX?.getChild('item');
		const occupant: MucRemoteOccupant = {
			nick,
			jid: item?.attrs.jid,
			role: item?.attrs.role ?? 'participant',
			affiliation: item?.attrs.affiliation ?? 'none',
		};

		if (presence.attrs.type === 'unavailable') {
			this.occupants.delete(nick);
			this.deps.onOccupantLeft(nick);
			return;
		}

		this.occupants.set(nick, occupant);

		const isSelf = userX?.getChildren('status').some((status) => status.attrs.code === String(MUC_STATUS.selfPresence)) ?? false;
		if (isSelf && this.state === 'joining') {
			this.state = 'joined';
			this.deps.onJoined([...this.occupants.values()]);
		} else if (this.state === 'joined') {
			this.deps.onOccupantJoined(occupant);
		}
	}

	handleMessage(message: Element): void {
		const [roomJid, nick] = splitOccupantJid(message.attrs.from ?? '');
		const body = message.getChildText('body');
		const retractId = parseRetractId(message);
		if (roomJid !== this.deps.roomJid || !nick || (!body && !retractId)) {
			return;
		}
		const originId = message.getChild('origin-id', NS_SID)?.attrs.id ?? message.attrs.id;
		const stanzaId = this.roomStanzaId(message);
		const isOwnReflection = nick === this.deps.nick;
		if (isOwnReflection) {
			if (originId && stanzaId && !retractId && !parseReplaceId(message)) {
				this.deps.onOwnMessageArchived?.({ id: originId, stanzaId });
			}
			return;
		}
		this.deps.onMessage({
			fromNick: nick,
			body: body ?? '',
			id: stanzaId,
			originId,
			senderId: message.attrs.id,
			occupantId: message.getChild('occupant-id', NS_OCCUPANT_ID)?.attrs.id,
			replaceId: parseReplaceId(message),
			retractId,
			securityLabel: parseSecurityLabel(message)?.label,
			raw: message,
		});
	}

	/** The XEP-0359 id the room itself stamped, by its bare JID; one naming anyone else may come from an occupant (XEP-0359 §3, §6). */
	private roomStanzaId(message: Element): string | undefined {
		const isRoom = (by: string | undefined): boolean => {
			try {
				return !!by && !by.includes('/') && normalizeRoomJid(by) === normalizeRoomJid(this.deps.roomJid);
			} catch {
				return false;
			}
		};
		return message.getChildren('stanza-id', NS_SID).find((stanzaId) => !!stanzaId.attrs.id && isRoom(stanzaId.attrs.by))?.attrs.id;
	}

	markStale(): void {
		this.state = 'closed';
		this.occupants.clear();
	}
}

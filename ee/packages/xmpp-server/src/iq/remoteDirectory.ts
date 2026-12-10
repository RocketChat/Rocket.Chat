import type Element from 'ltx/lib/Element';

import type { SearchForm, SearchResults } from './search';
import { buildSearchFormRequest, buildSearchSubmit, parseSearchForm, parseSearchResults } from './search';
import { normalizeDomain, normalizeRoomJid } from '../jid/normalize';
import { xml } from '../xml/build';
import { parseDataForm } from '../xml/dataForm';
import { NS_DISCO_INFO, NS_DISCO_ITEMS, NS_MUC, NS_RSM, NS_SEARCH } from '../xml/namespaces';
import { parseSecurityLabel } from '../xml/securityLabel';

/** Rooms asked of a conference service at a time, when it pages its list (XEP-0059) */
export const REMOTE_ROOM_PAGE_SIZE = 50;

/** The most rooms one listing gives, when the service does not page its list (fmn-spiral-6 remote-rooms R4) */
export const REMOTE_ROOM_LIST_CAP = 200;

/** How long a listing waits on any one room's disco#info, and on all of them together */
const ROOM_INFO_TIMEOUT_MS = 5_000;
const ROOM_INFO_BUDGET_MS = 20_000;
const ROOM_INFO_CONCURRENCY = 10;

/** How many items of a server's disco#items are asked what they are, when looking for one of its services */
const SERVICE_CANDIDATES = 20;

const NS_MUC_ROOMINFO = 'http://jabber.org/protocol/muc#roominfo';

/** Sends a request IQ and settles with its result, as `XMPPServer.requestIq` does */
export type RequestIq = (iq: Element, options?: { timeoutMs?: number }) => Promise<Element>;

/** What an entity's disco#info says it is and supports */
export type DiscoInfo = {
	identities: Array<{ category: string; type: string; name?: string }>;
	features: string[];
	query: Element;
};

/** What a remote room says of itself in its disco#info (XEP-0045 section 6.4) */
export type RemoteRoomInfo = {
	name?: string;
	description?: string;
	occupants?: number;
	membersOnly: boolean;
	passwordProtected: boolean;
	moderated: boolean;
	/** The XEP-0258 label the room states, if it states one */
	securityLabel?: Element;
};

/** A room a conference service lists, with what its disco#info told when it answered in time */
export type RemoteRoomListing = { jid: string; name?: string; info?: RemoteRoomInfo };

/** One page of a conference service's rooms; `next` asks for the following page */
export type RemoteRoomPage = { rooms: RemoteRoomListing[]; next?: string; truncated: boolean };

export function buildDiscoInfoRequest(from: string, to: string): Element {
	return xml('iq', { type: 'get', from, to }, xml('query', { xmlns: NS_DISCO_INFO }));
}

export function parseDiscoInfo(result: Element): DiscoInfo {
	const query = result.getChild('query', NS_DISCO_INFO) ?? xml('query', { xmlns: NS_DISCO_INFO });
	return {
		identities: query.getChildren('identity').map((identity) => ({
			category: identity.attrs.category ?? '',
			type: identity.attrs.type ?? '',
			...(identity.attrs.name && { name: identity.attrs.name }),
		})),
		features: query.getChildren('feature').flatMap((feature) => (feature.attrs.var ? [feature.attrs.var] : [])),
		query,
	};
}

const hasIdentity = (info: DiscoInfo, category: string, type: string): boolean =>
	info.identities.some((identity) => identity.category === category && identity.type === type);

/** Whether the entity is a multi-user chat: a room or the service hosting rooms (XEP-0045 section 6.1) */
export const isConference = (info: DiscoInfo): boolean => hasIdentity(info, 'conference', 'text') && info.features.includes(NS_MUC);

/** Whether the entity answers user searches (XEP-0055 section 2.4); a room directory searches rooms, not users (R6) */
export const isUserSearchService = (info: DiscoInfo): boolean =>
	info.features.includes(NS_SEARCH) &&
	!info.identities.some((identity) => identity.category === 'conference') &&
	!hasIdentity(info, 'directory', 'chatroom');

/** A remote room's name, description, occupant count and admission rules, as far as its disco#info gives them */
export function describeRemoteRoom(info: DiscoInfo): RemoteRoomInfo {
	const form = parseDataForm(info.query);
	const roomInfo = form?.formType === NS_MUC_ROOMINFO ? form : undefined;
	const valueOf = (name: string): string | undefined =>
		roomInfo?.fields.find((field) => field.var === name)?.values[0]?.trim() || undefined;
	const occupants = Number.parseInt(valueOf('muc#roominfo_occupants') ?? '', 10);
	const name = info.identities.find((identity) => identity.category === 'conference')?.name;
	const description = valueOf('muc#roominfo_description');
	const securityLabel = parseSecurityLabel(info.query)?.label;
	return {
		...(name && { name }),
		...(description && { description }),
		...(Number.isFinite(occupants) && occupants >= 0 && { occupants }),
		membersOnly: info.features.includes('muc_membersonly'),
		passwordProtected: info.features.includes('muc_passwordprotected'),
		moderated: info.features.includes('muc_moderated'),
		...(securityLabel && { securityLabel }),
	};
}

export function buildDiscoItemsRequest(from: string, to: string, page?: { max: number; after?: string }): Element {
	const set =
		page && xml('set', { xmlns: NS_RSM }, xml('max', {}, String(page.max)), page.after ? xml('after', {}, page.after) : undefined);
	return xml('iq', { type: 'get', from, to }, xml('query', { xmlns: NS_DISCO_ITEMS }, set));
}

/** The items a disco#items result lists and, when the entity paged them (XEP-0059), the id that asks for the next page */
export function parseDiscoItems(result: Element): { items: Array<{ jid: string; name?: string }>; next?: string; paged: boolean } {
	const query = result.getChild('query', NS_DISCO_ITEMS);
	const items = (query?.getChildren('item') ?? []).flatMap((item) =>
		item.attrs.jid && !item.attrs.node ? [{ jid: item.attrs.jid, ...(item.attrs.name && { name: item.attrs.name }) }] : [],
	);
	const set = query?.getChild('set', NS_RSM);
	if (!set) {
		return { items, paged: false };
	}
	const last = set.getChildText('last') ?? undefined;
	const count = Number.parseInt(set.getChildText('count') ?? '', 10);
	const firstIndex = Number.parseInt(set.getChild('first')?.attrs.index ?? '', 10);
	const reachedEnd = Number.isFinite(count) && Number.isFinite(firstIndex) && firstIndex + items.length >= count;
	return { items, paged: true, ...(last && items.length > 0 && !reachedEnd && { next: last }) };
}

const domainOf = (jid: string): string => jid.split('/')[0].split('@').pop() ?? '';

/** Runs `task` on each item, `concurrency` at a time, leaving undefined for those not started before `deadline` or that failed */
async function mapUntil<T, R>(
	items: T[],
	{ concurrency, deadline, now }: { concurrency: number; deadline: number; now: () => number },
	task: (item: T) => Promise<R>,
): Promise<Array<R | undefined>> {
	const results: Array<R | undefined> = new Array(items.length).fill(undefined);
	let next = 0;
	const worker = async (): Promise<void> => {
		while (next < items.length && now() < deadline) {
			const index = next++;
			results[index] = await task(items[index]).catch(() => undefined);
		}
	};
	await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
	return results;
}

/** The client side of finding rooms and people on another server: service discovery and user search (fmn-spiral-6 remote-rooms) */
export class RemoteDirectoryClient {
	constructor(
		private readonly deps: {
			requestIq: RequestIq;
			/** The address the requests come from: this server's domain */
			from: string;
			now?: () => number;
		},
	) {}

	private now(): number {
		return this.deps.now?.() ?? Date.now();
	}

	async discoInfo(to: string, timeoutMs?: number): Promise<DiscoInfo> {
		return parseDiscoInfo(await this.deps.requestIq(buildDiscoInfoRequest(this.deps.from, to), { timeoutMs }));
	}

	/**
	 * `address` itself when its disco#info is what `wanted` looks for, otherwise the first item of its disco#items that is
	 * and that `allowed` lets this server ask; none when neither is.
	 */
	async findService(
		address: string,
		wanted: (info: DiscoInfo) => boolean,
		allowed: (jid: string) => boolean,
	): Promise<{ jid: string; info: DiscoInfo } | undefined> {
		const info = await this.discoInfo(address);
		if (wanted(info)) {
			return { jid: address, info };
		}
		const { items } = parseDiscoItems(await this.deps.requestIq(buildDiscoItemsRequest(this.deps.from, address)));
		const candidates = items.filter((item) => !item.jid.includes('@') && allowed(item.jid)).slice(0, SERVICE_CANDIDATES);
		const infos = await Promise.all(candidates.map((item) => this.discoInfo(item.jid, ROOM_INFO_TIMEOUT_MS).catch(() => undefined)));
		const index = infos.findIndex((candidate) => candidate && wanted(candidate));
		return index === -1 ? undefined : { jid: candidates[index].jid, info: infos[index] as DiscoInfo };
	}

	/**
	 * A page of the rooms the conference service `service` lists, each with what its disco#info says when it answers in
	 * time; paged when the service pages, otherwise cut at {@link REMOTE_ROOM_LIST_CAP} (R4).
	 */
	async listRooms(service: string, after?: string): Promise<RemoteRoomPage> {
		const result = await this.deps.requestIq(
			buildDiscoItemsRequest(this.deps.from, service, { max: REMOTE_ROOM_PAGE_SIZE, ...(after && { after }) }),
		);
		const { items, next, paged } = parseDiscoItems(result);
		const serviceDomain = normalizeDomain(service);
		const rooms = items.flatMap((item) => {
			try {
				const jid = normalizeRoomJid(item.jid);
				return domainOf(jid) === serviceDomain ? [{ jid, ...(item.name && { name: item.name }) }] : [];
			} catch {
				return [];
			}
		});
		const shown = rooms.slice(0, paged ? REMOTE_ROOM_PAGE_SIZE : REMOTE_ROOM_LIST_CAP);
		const deadline = this.now() + ROOM_INFO_BUDGET_MS;
		const infos = await mapUntil(shown, { concurrency: ROOM_INFO_CONCURRENCY, deadline, now: () => this.now() }, async (room) =>
			describeRemoteRoom(await this.discoInfo(room.jid, ROOM_INFO_TIMEOUT_MS)),
		);
		return {
			rooms: shown.map((room, index) => ({ ...room, ...(infos[index] && { info: infos[index] }) })),
			...(paged && next && { next }),
			truncated: rooms.length > shown.length,
		};
	}

	/** The search form the search service `service` offers; none when it offers no field (R6) */
	async searchForm(service: string): Promise<SearchForm | undefined> {
		return parseSearchForm(await this.deps.requestIq(buildSearchFormRequest(this.deps.from, service)));
	}

	/** Fills `form` with `values` and gives the users `service` finds (R6) */
	async search(service: string, form: SearchForm, values: Record<string, string>): Promise<SearchResults> {
		return parseSearchResults(await this.deps.requestIq(buildSearchSubmit(this.deps.from, service, form, values)));
	}
}

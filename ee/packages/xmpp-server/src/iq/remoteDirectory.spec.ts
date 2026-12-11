import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import {
	REMOTE_ROOM_LIST_CAP,
	REMOTE_ROOM_PAGE_SIZE,
	RemoteDirectoryClient,
	describeRemoteRoom,
	isConference,
	isUserSearchService,
} from './remoteDirectory';
import { NS_DISCO_INFO, NS_DISCO_ITEMS, NS_RSM } from '../xml/namespaces';

const stanza = (text: string): Element => parse(text) as unknown as Element;

const CONFERENCE = `<identity category='conference' type='text'/><feature var='http://jabber.org/protocol/muc'/>`;

const infoResult = (body: string): Element =>
	stanza(`<iq type='result' id='i'><query xmlns='http://jabber.org/protocol/disco#info'>${body}</query></iq>`);

const itemsResult = (jids: string[], set = ''): Element =>
	stanza(
		`<iq type='result' id='i'><query xmlns='http://jabber.org/protocol/disco#items'>${jids
			.map((jid) => `<item jid='${jid}'/>`)
			.join('')}${set}</query></iq>`,
	);

/** A remote server answering each request by what it asks and of whom */
const remote = (answer: (kind: 'info' | 'items', to: string, iq: Element) => Element | undefined) =>
	jest.fn(async (iq: Element) => {
		const kind = iq.getChild('query', NS_DISCO_INFO) ? 'info' : 'items';
		const reply = answer(kind, iq.attrs.to, iq);
		if (!reply) {
			throw new Error('no answer');
		}
		return reply;
	});

describe('RemoteDirectoryClient (fmn-spiral-6 remote-rooms)', () => {
	it('R4: finds the conference service among the items of a server address', async () => {
		const requestIq = remote((kind, to) => {
			if (kind === 'items') return itemsResult(['conference.remote.tld', 'pubsub.remote.tld', 'alice@remote.tld', 'blocked.other.tld']);
			if (to === 'conference.remote.tld') return infoResult(CONFERENCE);
			return infoResult(`<identity category='server' type='im'/>`);
		});
		const client = new RemoteDirectoryClient({ requestIq, from: 'rc.tld' });

		const found = await client.findService('remote.tld', isConference, (jid) => jid.endsWith('remote.tld'));

		expect(found?.jid).toBe('conference.remote.tld');
		const asked = requestIq.mock.calls.map(([iq]) => iq.attrs.to);
		expect(asked).not.toContain('alice@remote.tld');
		expect(asked).not.toContain('blocked.other.tld');
	});

	it('R4: takes the address itself when it is the service, and finds none when no item is', async () => {
		const service = new RemoteDirectoryClient({ requestIq: remote(() => infoResult(CONFERENCE)), from: 'rc.tld' });
		expect((await service.findService('conference.remote.tld', isConference, () => true))?.jid).toBe('conference.remote.tld');

		const none = new RemoteDirectoryClient({
			requestIq: remote((kind) => (kind === 'items' ? itemsResult(['pubsub.remote.tld']) : infoResult(''))),
			from: 'rc.tld',
		});
		expect(await none.findService('remote.tld', isUserSearchService, () => true)).toBeUndefined();
	});

	it('R6: skips a conference service that searches rooms and finds the user directory', async () => {
		const requestIq = remote((kind, to) => {
			if (kind === 'items') return itemsResult(['conference.remote.tld', 'search.remote.tld']);
			if (to === 'conference.remote.tld') {
				return infoResult(`${CONFERENCE}<identity category='directory' type='chatroom'/><feature var='jabber:iq:search'/>`);
			}
			if (to === 'search.remote.tld') return infoResult(`<identity category='directory' type='user'/><feature var='jabber:iq:search'/>`);
			return infoResult(`<identity category='server' type='im'/>`);
		});
		const client = new RemoteDirectoryClient({ requestIq, from: 'rc.tld' });

		expect((await client.findService('remote.tld', isUserSearchService, () => true))?.jid).toBe('search.remote.tld');
		expect(await client.findService('remote.tld', isUserSearchService, (jid) => jid !== 'search.remote.tld')).toBeUndefined();
	});

	it('R4: lists the rooms of the service with name, description, occupants and admission rules', async () => {
		const requestIq = remote((kind) => {
			if (kind === 'items') return itemsResult(['Ops@Conference.Remote.tld', 'stray@elsewhere.tld']);
			return infoResult(`<identity category='conference' type='text' name='Operations'/>
				<feature var='http://jabber.org/protocol/muc'/><feature var='muc_membersonly'/><feature var='muc_passwordprotected'/>
				<x xmlns='jabber:x:data' type='result'>
					<field var='FORM_TYPE' type='hidden'><value>http://jabber.org/protocol/muc#roominfo</value></field>
					<field var='muc#roominfo_description'><value>Daily ops</value></field>
					<field var='muc#roominfo_occupants'><value>7</value></field>
				</x>`);
		});
		const client = new RemoteDirectoryClient({ requestIq, from: 'rc.tld' });

		const page = await client.listRooms('conference.remote.tld');

		expect(page.rooms).toEqual([
			{
				jid: 'ops@conference.remote.tld',
				info: { name: 'Operations', description: 'Daily ops', occupants: 7, membersOnly: true, passwordProtected: true, moderated: false },
			},
		]);
		expect(page.truncated).toBe(false);
		expect(page.next).toBeUndefined();
	});

	it('R4: asks for pages when the service pages its list, and gives the id of the next page until the last', async () => {
		const rooms = Array.from({ length: REMOTE_ROOM_PAGE_SIZE }, (_, index) => `r${index}@conference.remote.tld`);
		const requestIq = remote((kind, _to, iq) => {
			if (kind === 'info') return infoResult(CONFERENCE);
			const after = iq.getChild('query', NS_DISCO_ITEMS)?.getChild('set', NS_RSM)?.getChildText('after');
			const first = after ? REMOTE_ROOM_PAGE_SIZE : 0;
			return itemsResult(
				rooms,
				`<set xmlns='${NS_RSM}'><first index='${first}'>a</first><last>${after ? 'z' : 'r49'}</last><count>100</count></set>`,
			);
		});
		const client = new RemoteDirectoryClient({ requestIq, from: 'rc.tld' });

		const first = await client.listRooms('conference.remote.tld');
		expect(first.rooms).toHaveLength(REMOTE_ROOM_PAGE_SIZE);
		expect(first.next).toBe('r49');
		const set = requestIq.mock.calls[0][0].getChild('query', NS_DISCO_ITEMS)?.getChild('set', NS_RSM);
		expect(set?.getChildText('max')).toBe(String(REMOTE_ROOM_PAGE_SIZE));

		const second = await client.listRooms('conference.remote.tld', 'r49');
		expect(second.next).toBeUndefined();
	});

	it('R4: cuts an unpaged list at the cap and says it was cut', async () => {
		const rooms = Array.from({ length: REMOTE_ROOM_LIST_CAP + 5 }, (_, index) => `r${index}@conference.remote.tld`);
		const client = new RemoteDirectoryClient({
			requestIq: remote((kind) => (kind === 'items' ? itemsResult(rooms) : infoResult(CONFERENCE))),
			from: 'rc.tld',
		});

		const page = await client.listRooms('conference.remote.tld');

		expect(page.rooms).toHaveLength(REMOTE_ROOM_LIST_CAP);
		expect(page.truncated).toBe(true);
	});

	it('R4: lists a room whose disco#info does not answer, without its details, and stops asking once the time budget is spent', async () => {
		let clock = 0;
		const requestIq = remote((kind, to) => {
			if (kind === 'items') return itemsResult(['quiet@conference.remote.tld', 'late@conference.remote.tld']);
			clock += 25_000;
			return to.startsWith('quiet') ? undefined : infoResult(CONFERENCE);
		});
		const client = new RemoteDirectoryClient({ requestIq, from: 'rc.tld', now: () => clock });

		const page = await client.listRooms('conference.remote.tld');

		expect(page.rooms.map((room) => room.jid)).toEqual(['quiet@conference.remote.tld', 'late@conference.remote.tld']);
		expect(page.rooms.every((room) => !room.info)).toBe(true);
	});

	it('R4: reads the security label a room states in its disco#info', async () => {
		const client = new RemoteDirectoryClient({
			requestIq: remote(() =>
				infoResult(
					`${CONFERENCE}<securitylabel xmlns='urn:xmpp:sec-label:0'><displaymarking>SECRET</displaymarking><label/></securitylabel>`,
				),
			),
			from: 'rc.tld',
		});

		const { securityLabel } = describeRemoteRoom(await client.discoInfo('ops@conference.remote.tld'));
		expect(securityLabel?.getChildText('displaymarking')).toBe('SECRET');
	});
});

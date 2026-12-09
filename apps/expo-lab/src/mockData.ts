import type { ChatMessage, RoomItem } from './types';
import { letterAvatars } from './mockAvatars';

// EXPO_PUBLIC_CHAT_MOCK_AVATARS=real points mock avatars at a public server's real endpoints and adds a very large upload,
// and the room and message lists grow to the size of a real account
export const realAvatars = process.env.EXPO_PUBLIC_CHAT_MOCK_AVATARS === 'real';

const longNames = [
	'omnichannel-pr-notifications',
	'engineering-platform-architecture-weekly',
	'support-escalations-emea',
	'release-train-9-0-0-coordination',
];

function extraRooms(): RoomItem[] {
	if (!realAvatars) return [];
	return Array.from({ length: 34 }, (_, i) => {
		const t = (['c', 'p', 'd'] as const)[i % 3];
		const name = t === 'd' ? `person.number${i}` : `${longNames[i % longNames.length]}-${i}`;
		return { rid: `x${i}`, t, name, title: name, unread: i % 4 === 0 ? i : 0, sortKey: String(0.9 - i / 100) };
	});
}

export const mockRooms: RoomItem[] = [
	{
		rid: 'r1',
		t: 'c',
		name: 'general',
		title: 'general',
		unread: 3,
		sortKey: '5',
		lm: new Date().toISOString(),
		lastMessageText: 'Release notes are up, please review before EOD',
		lastMessageUser: 'rafael',
	},
	{
		rid: 'r2',
		t: 'c',
		name: 'design-review',
		title: 'design-review',
		unread: 0,
		sortKey: '4',
		lm: new Date(Date.now() - 3600_000).toISOString(),
		lastMessageText: 'Looks good, approved',
		lastMessageUser: 'maria',
	},
	{
		rid: 'r3',
		t: 'p',
		name: 'launch-team',
		title: 'launch-team',
		unread: 12,
		sortKey: '3',
		lm: new Date(Date.now() - 86400_000).toISOString(),
		lastMessageText: 'Can we move the launch to next week?',
		lastMessageUser: 'carlos',
	},
	{
		rid: 'r4',
		t: 'd',
		name: 'ada.lovelace',
		title: 'ada.lovelace',
		unread: 0,
		sortKey: '2',
		lm: new Date(Date.now() - 172800_000).toISOString(),
		lastMessageText: 'Thanks for the update!',
	},
	{
		rid: 'r5',
		t: 'c',
		name: 'a-channel-with-a-rather-long-name-that-must-truncate',
		title: 'a-channel-with-a-rather-long-name-that-must-truncate',
		unread: 120,
		sortKey: '1',
		lm: new Date(Date.now() - 604800_000).toISOString(),
		lastMessageText: 'This is a very long message that should be truncated in the sidebar preview because it exceeds what fits in one line',
		lastMessageUser: 'bot',
	},
	...extraRooms(),
];

// There is no server to serve /avatar in mock mode: a letter PNG per name (src/mockAvatars.ts), and two solid squares as plain uploads
const solids: Record<string, string> = {
	'design-review':
		'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAIAAABvFaqvAAAAH0lEQVR42mN4EOVNFcQwatCoQaMGjRo0atCoQQNvEAAEs2tuqhHb7AAAAABJRU5ErkJggg==',
	'launch-team':
		'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAIAAABvFaqvAAAAH0lEQVR42mPw7n5AFcQwatCoQaMGjRo0atCoQQNvEAC/HdmupEWdSgAAAABJRU5ErkJggg==',
};

// Two names use the public default (SVG) avatars so the SVG path shows in mock mode
const publicDefaults: Record<string, string> = {
	'general': 'https://open.rocket.chat/avatar/rocket.cat',
	'ada.lovelace': 'https://open.rocket.chat/avatar/ggazzo',
};

const realFormats = [
	'https://open.rocket.chat/avatar/rocket.cat',
	'https://open.rocket.chat/avatar/ggazzo',
	'https://open.rocket.chat/avatar/admin',
	'https://open.rocket.chat/avatar/room/GENERAL',
	'https://open.rocket.chat/avatar/%23general',
	// 1800x1200 JPEG: an upload far larger than any avatar slot
	'https://upload.wikimedia.org/wikipedia/commons/a/a7/Camponotus_flavomarginatus_ant.jpg',
];

const realAvatar = (name: string) => realFormats[[...name].reduce((h, c) => h + c.charCodeAt(0), 0) % realFormats.length];

export const mockAvatar = (name: string) =>
	realAvatars
		? realAvatar(name)
		: (publicDefaults[name] ?? solids[name] ?? letterAvatars[name[0]?.toUpperCase() ?? ''] ?? solids['design-review']);

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

// md values are the output of message-parser's parse() for msg
const user = {
	ada: { _id: 'u1', username: 'ada.lovelace', name: 'Ada Lovelace' },
	grace: { _id: 'u2', username: 'grace.hopper', name: 'Grace Hopper' },
};
const text = (value: string) => ({ type: 'PLAIN_TEXT', value }) as const;

// Newest first, as loadHistory returns it
const baseMessages: ChatMessage[] = [
	{
		_id: 'm-blocks',
		rid: 'r1',
		ts: at(1),
		_updatedAt: at(1),
		msg: '',
		blocks: [
			{
				type: 'section',
				appId: 'sample-app',
				blockId: 'mb1',
				text: { type: 'mrkdwn', text: '*Deploy finished* for `web-client`. Approve the rollout?' },
				accessory: {
					type: 'button',
					appId: 'sample-app',
					blockId: 'mb1',
					actionId: 'approve',
					text: { type: 'plain_text', text: 'Approve' },
					style: 'primary',
				},
			},
			{ type: 'context', appId: 'sample-app', blockId: 'mb2', elements: [{ type: 'mrkdwn', text: 'Posted by *Build bot*' }] },
		],
		u: { _id: 'u3', username: 'build.bot', name: 'Build Bot' },
	},
	{
		_id: 'm-sys-join',
		rid: 'r1',
		ts: at(1.5),
		_updatedAt: at(1.5),
		msg: 'alan.turing',
		t: 'uj',
		u: { _id: 'u7', username: 'alan.turing', name: 'Alan Turing' },
	},
	{
		_id: 'm5',
		rid: 'r1',
		ts: at(2),
		_updatedAt: at(2),
		msg: 'Shipping the **build** now, _carefully_ with `yarn build`.',
		md: [
			{
				type: 'PARAGRAPH',
				value: [
					text('Shipping the '),
					{ type: 'BOLD', value: [text('build')] },
					text(' now, '),
					{ type: 'ITALIC', value: [text('carefully')] },
					text(' with '),
					{ type: 'INLINE_CODE', value: text('yarn build') },
					text('.'),
				],
			},
		],
		reactions: { ':tada:': { usernames: ['grace.hopper', 'alan.turing'] }, ':eyes:': { usernames: ['grace.hopper'] } },
		attachments: [{ title: 'release-notes.pdf', title_link: '/file-upload/abc123/release-notes.pdf', type: 'file' }],
		u: user.ada,
	},
	{
		_id: 'm-sys-topic',
		rid: 'r1',
		ts: at(5),
		_updatedAt: at(5),
		msg: 'Release coordination for 9.0',
		t: 'room_changed_topic',
		u: user.grace,
	},
	{
		_id: 'm4',
		rid: 'r1',
		ts: at(9),
		_updatedAt: at(8),
		editedAt: at(8),
		editedBy: { _id: 'u2', username: 'grace.hopper' },
		tcount: 3,
		tlm: at(10),
		msg: 'See https://rocket.chat and ask @ada.lovelace in #general',
		md: [
			{
				type: 'PARAGRAPH',
				value: [
					text('See '),
					{ type: 'LINK', value: { src: text('https://rocket.chat'), label: [text('https://rocket.chat')] } },
					text(' and ask '),
					{ type: 'MENTION_USER', value: text('ada.lovelace') },
					text(' in '),
					{ type: 'MENTION_CHANNEL', value: text('general') },
				],
			},
		],
		mentions: [{ _id: 'u1', username: 'ada.lovelace', name: 'Ada Lovelace', type: 'user' }],
		channels: [{ _id: 'r1', name: 'general' }],
		u: user.grace,
	},
	{
		_id: 'm-img',
		rid: 'r1',
		ts: at(10),
		_updatedAt: at(10),
		msg: '',
		attachments: [
			{
				title: 'screenshot.png',
				title_link: '/file-upload/xyz789/screenshot.png',
				image_url:
					'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Camponotus_flavomarginatus_ant.jpg/320px-Camponotus_flavomarginatus_ant.jpg',
				image_dimensions: { width: 320, height: 213 },
			},
		],
		u: user.ada,
	},
	{
		_id: 'm-audio',
		rid: 'r1',
		ts: at(10.5),
		_updatedAt: at(10.5),
		msg: '',
		attachments: [
			{
				title: 'voice-message.ogg',
				title_link: '/file-upload/abc456/voice-message.ogg',
				audio_url: '/file-upload/abc456/voice-message.ogg',
				audio_type: 'audio/ogg',
			},
		],
		u: user.grace,
	},
	{
		_id: 'm-thread',
		rid: 'r1',
		ts: at(10),
		_updatedAt: at(10),
		msg: 'Looking good, ship it!',
		md: [{ type: 'PARAGRAPH', value: [text('Looking good, ship it!')] }],
		tmid: 'm4',
		u: user.ada,
	},
	{
		_id: 'm3',
		rid: 'r1',
		ts: at(15),
		_updatedAt: at(15),
		msg: '- one\n- two\n- three',
		md: [
			{
				type: 'UNORDERED_LIST',
				value: [
					{ type: 'LIST_ITEM', value: [text('one')] },
					{ type: 'LIST_ITEM', value: [text('two')] },
					{ type: 'LIST_ITEM', value: [text('three')] },
				],
			},
		],
		u: { _id: 'u3', username: 'alan.turing' },
	},
	{
		_id: 'm2',
		rid: 'r1',
		ts: at(31),
		_updatedAt: at(31),
		msg: '> Can someone review the pull request?\nI can take it.',
		md: [
			{ type: 'QUOTE', value: [{ type: 'PARAGRAPH', value: [text('Can someone review the pull request?')] }] },
			{ type: 'PARAGRAPH', value: [text('I can take it.')] },
		],
		u: user.ada,
	},
	{ _id: 'm1', rid: 'r1', ts: at(60), _updatedAt: at(60), msg: 'Good morning everyone.', u: user.grace },
];

const authors = [
	user.ada,
	user.grace,
	{ _id: 'u4', username: 'build.bot', name: 'Build Bot' },
	{ _id: 'u5', username: 'a.person.with.a.very.long.username', name: 'A Person With A Rather Long Display Name' },
	{ _id: 'u6', username: 'no.display.name' },
];

const fillerBodies = [
	'Short one.',
	'A longer message that has to wrap over more than one line on a phone screen, with **bold** and `code` inside it.',
	'Review requested on the pull request, please take a look when you can.',
	'ok',
];

// Older history, so the list is long enough to virtualize
const filler: ChatMessage[] = realAvatars
	? Array.from({ length: 48 }, (_, i) => {
			const body = fillerBodies[i % fillerBodies.length];
			return {
				_id: `f${i}`,
				rid: 'r1',
				ts: at(90 + i * 7),
				_updatedAt: at(90 + i * 7),
				msg: body,
				md: [{ type: 'PARAGRAPH', value: [text(body)] }],
				u: authors[i % authors.length],
			};
		})
	: [];

export const mockMessages: ChatMessage[] = [...baseMessages, ...filler];

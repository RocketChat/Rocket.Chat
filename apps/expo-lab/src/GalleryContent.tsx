import { Component, useState, type ReactNode } from 'react';
import { Platform, Text as RNText, View } from 'react-native';
import {
	Avatar,
	Badge,
	Banner,
	Button,
	Callout,
	CheckBox,
	Chip,
	Field,
	FieldHint,
	FieldLabel,
	FieldRow,
	NumberInput,
	TextAreaInput,
	TextInput,
	Contextualbar,
	ContextualbarContent,
	ContextualbarHeader,
	ContextualbarTitle,
	Icon,
	Item,
	ItemContent,
	ItemIcon,
	ItemMeta,
	ItemTitle,
	Message,
	MessageBody,
	MessageContainer,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageTimestamp,
	MessageUsername,
	NavBar,
	NavBarSection,
	PasswordInput,
	SidebarItem,
	SidebarItemContent,
	SidebarItemTitle,
	Tag,
	ToggleSwitch,
} from '@rocket.chat/fuselage';

import { parse, type Root } from '@rocket.chat/message-parser';
import { Markup } from '@rocket.chat/gazzodown';
import { UiKitMessage } from '@rocket.chat/fuselage-ui-kit';

import { AppAvatar, SvgAvatar, trimSvg } from './AppAvatar';
import { largeImageUrl, realRoomSvg, realUserSvg, svgVariants } from './avatarSamples';
import { mockAvatar, mockMessages } from './mockData';
import { samplePayloads } from './uikit/payloads';
import { gradientJpeg, gradientPng, letterAvatars } from './mockAvatars';

// A frame that throws must not blank the screen: the error is the finding for that component
class Probe extends Component<{ children: ReactNode }, { error?: string }> {
	state: { error?: string } = {};

	static getDerivedStateFromError(error: Error) {
		return { error: `${error.name}: ${error.message}`.slice(0, 300) };
	}

	render() {
		if (this.state.error) return <RNText style={{ color: 'crimson', fontSize: 12 }}>{this.state.error}</RNText>;
		return this.props.children;
	}
}


type FiberLike = { type?: unknown; memoizedProps?: Record<string, unknown> | null; child?: FiberLike | null; sibling?: FiberLike | null };

const pressKeys = ['onPress', 'onPressIn', 'onClick', 'onResponderRelease', 'onStartShouldSetResponder'];

const fiberName = (fiber: FiberLike) => {
	const type = fiber.type as { displayName?: string; name?: string } | string | undefined;
	return typeof type === 'string' ? type : (type?.displayName ?? type?.name ?? '?');
};

// Dev probe: lists the fibers under it that carry a press prop, which is how a missing handler on the frame shows without touch input
class PressProbe extends Component<{ label: string; children: ReactNode }, { found?: string }> {
	state: { found?: string } = {};

	componentDidMount() {
		const root = (this as unknown as { _reactInternals?: FiberLike })._reactInternals;
		const hits: string[] = [];
		const walk = (fiber: FiberLike | null | undefined) => {
			for (let f = fiber; f; f = f.sibling) {
				const keys = pressKeys.filter((k) => typeof f.memoizedProps?.[k] === 'function');
				if (keys.length) hits.push(`${fiberName(f)}[${keys.join(',')}]`);
				walk(f.child);
			}
		};
		walk(root?.child);
		this.setState({ found: hits.length ? hits.join(' > ') : 'NO press prop on any fiber' });
	}

	render() {
		return (
			<View>
				{this.props.children}
				<RNText style={{ fontSize: 10, color: this.state.found?.startsWith('NO') ? 'crimson' : '#060' }}>
					{this.props.label}: {this.state.found ?? '...'}
				</RNText>
			</View>
		);
	}
}

// Natively these throw on a DOM tag and the dev overlay covers the screen; EXPO_PUBLIC_GALLERY_PROBE=1 renders them anyway
const skipThrowing = Platform.OS !== 'web' && process.env.EXPO_PUBLIC_GALLERY_PROBE !== '1';

// EXPO_PUBLIC_GALLERY_ONLY=Item,NavBar shows only the cells whose name contains one of them, to photograph a part of a long gallery
const only = process.env.EXPO_PUBLIC_GALLERY_ONLY?.split(',').filter(Boolean);

function Cell({ name, children, presses, throws, column, bleed }: { name: string; children: ReactNode; presses?: number; throws?: boolean; column?: boolean; bleed?: boolean }) {
	if (only && !only.some((part: string) => name.includes(part))) return null;

	return (
		<View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#ddd' }}>
			<RNText style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>
				{name}
				{presses === undefined ? '' : ` | presses: ${presses}`}
			</RNText>
			<Probe>
				{throws && skipThrowing ? (
					<RNText style={{ fontSize: 12, color: 'crimson' }}>throws natively on a DOM tag (skipped)</RNText>
				) : column ? (
					<View style={{ gap: 2, marginHorizontal: bleed ? -16 : 0 }}>{children}</View>
				) : (
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{children}</View>
				)}
			</Probe>
		</View>
	);
}

// The server serves its default avatars as SVG (drawn by AppAvatar); the PNG is a remote bitmap
const avatarUrl = 'https://open.rocket.chat/avatar/rocket.cat';
const pngUrl = 'https://open.rocket.chat/images/logo/android-chrome-192x192.png';
const avatarFormats = [
	['svg', avatarUrl],
	['png', pngUrl],
	['png?etag', `${pngUrl}?etag=abc`],
	['jpeg', 'https://httpbin.org/image/jpeg'],
	['jpeg 2', 'https://picsum.photos/id/237/72/72.jpg'],
	['data png', gradientPng],
	['data jpeg', gradientJpeg],
	['data letter', letterAvatars.R],
] as const;

const astSamples = ['Shipping the **build** now, _carefully_ with `yarn build`.', 'See https://rocket.chat and ask @ada.lovelace in #general', '- one\n- two', '> quoted\nreply :tada:'];

// One node type per line, children indented
const astLines = (nodes: Root | readonly unknown[], depth = 0): string[] =>
	nodes.flatMap((node) => {
		const { type, value } = node as { type: string; value: unknown };
		const children = Array.isArray(value) ? astLines(value, depth + 1) : typeof value === 'object' && value !== null && 'type' in value ? astLines([value], depth + 1) : [];
		const leaf = typeof value === 'string' ? ` "${value}"` : '';
		return [`${'  '.repeat(depth)}${type}${leaf}`, ...children];
	});

function ParserAst() {
	return (
		<View style={{ gap: 8 }}>
			{astSamples.map((sample) => (
				<View key={sample}>
					<RNText style={{ fontSize: 11, fontWeight: 'bold' }}>{JSON.stringify(sample)}</RNText>
					<RNText style={{ fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>{astLines(parse(sample)).join('\n')}</RNText>
				</View>
			))}
		</View>
	);
}

const markupSamples = [
	'# Heading 1\n## Heading 2\n### Heading 3\nPlain with **bold**, _italic_, ~~strike~~, `inline code` and **bold _nested italic_ text**.',
	'Link [label](https://rocket.chat) and https://rocket.chat/docs, @ada.lovelace @all in #general :tada: :custom_emoji: :) ||spoiler||',
	'> quoted line\n> second line',
	'- one\n- two with [a link](https://rocket.chat)\n  - nested **bold**\n\n1. first\n2. second\n\n- [x] done\n- [ ] todo',
	'```ts\nconst veryLongLine = "this code line is long enough to need a horizontal scroll inside the block";\nconsole.log(veryLongLine);\n```',
	'color: #00ff88 and rgba(255, 0, 128, 255) \\(a+b\\)',
	'| a | b |\n|---|---|\n| 1 | 2 |',
	'$$x^2 + y^2$$ and \\(a+b\\)',
	'---',
	'<t:1700000000:f> and <t:1700000000:R>',
	':rocket: :tada:',
	'😀',
];


// ponytail: sharing plan — what can share web code vs native-only, and what blocks each
const sharingPlan: { status: string; label: string; detail: string }[] = [
	{ status: '✅', label: 'Callout, Divider, AlertBlock, CalloutBlock, DividerBlock', detail: 'Tamagui styled(View) — shared with web' },
	{ status: '✅', label: 'CheckBox, Tag, Badge, Chip, ToggleSwitch, Avatar, Icon', detail: 'Tamagui native — same code both platforms' },
	{ status: '✅', label: 'Message, Item, SidebarItem, Banner, NavBar, Contextualbar, Field, Inputs', detail: 'Routed through Box — Box.native.tsx maps HTML tags to RN views' },
	{ status: '✅', label: 'Box.native.tsx', detail: 'View/Text/Pressable/TextInput mapper — fontScale, color tokens, spacing, flex layout' },
	{ status: '✅', label: 'Button.native.tsx', detail: 'Pressable with button tokens — same variants as web' },
	{ status: '✅', label: 'SectionBlock, ContextBlock, HeaderBlock, ActionsBlock', detail: 'Web blocks shared via Box/Button native variants' },
	{ status: '🔒', label: 'ImageBlock', detail: 'Web uses document.createElement(img) preload — native needs RN Image' },
	{ status: '🔒', label: 'MarkdownBlock', detail: 'Web uses useAppTranslation (react-i18next) — native stays separate' },
	{ status: '⚡', label: 'Theme tokens (gazzodown, fuselage-ui-kit native)', detail: 'POC: fuselage-tokens JSON replaces hardcoded hex — light only, dark when theme lands' },
];

function SharingPlan() {
	return (
		<View style={{ gap: 4 }}>
			<RNText style={{ fontSize: 13, fontWeight: '700', marginBottom: 2 }}>Web/Native sharing plan</RNText>
			{sharingPlan.map(({ status, label, detail }) => (
				<View key={label}>
					<RNText style={{ fontSize: 12 }}>
						{status} {label}
					</RNText>
					<RNText style={{ fontSize: 10, color: '#888', marginLeft: 20 }}>{detail}</RNText>
				</View>
			))}
			<RNText style={{ fontSize: 10, color: '#888', marginTop: 4 }}>
				Box/Button .native.tsx unblock 4 blocks. ImageBlock stays native (RN Image). MarkdownBlock stays native (i18n dep).
			</RNText>
		</View>
	);
}

export function Content() {
	const [button, setButton] = useState(0);
	const [chip, setChip] = useState(0);
	const [item, setItem] = useState(0);
	const [sidebar, setSidebar] = useState(0);
	const [checked, setChecked] = useState(false);
	const [toggled, setToggled] = useState(true);

	return (
		<>
			<Cell name='Sharing plan — web/native code reuse'>
				<SharingPlan />
			</Cell>
			<Cell name='Button primary / secondary / danger' presses={button}>
				<Button variant='primary' onPress={() => setButton((n) => n + 1)}>
					Primary
				</Button>
				<Button variant='secondary' onPress={() => setButton((n) => n + 1)}>
					Secondary
				</Button>
				<Button variant='danger' onPress={() => setButton((n) => n + 1)}>
					Danger
				</Button>
			</Cell>
			<Cell name='Press attach probe (dev)'>
				<View style={{ gap: 6 }}>
					<PressProbe label='control View, no onPress'>
						<View style={{ height: 8 }} />
					</PressProbe>
					<PressProbe label='Button'>
						<Button onPress={() => undefined}>Button</Button>
					</PressProbe>
					<PressProbe label='Chip'>
						<Chip onPress={() => undefined}>Chip</Chip>
					</PressProbe>
					<PressProbe label='Tag'>
						<Tag onPress={() => undefined}>Tag</Tag>
					</PressProbe>
					<PressProbe label='Item'>
						<Item onPress={() => undefined}>
							<ItemContent>
								<ItemTitle>Item</ItemTitle>
							</ItemContent>
						</Item>
					</PressProbe>
					<PressProbe label='SidebarItem'>
						<SidebarItem onPress={() => undefined}>
							<SidebarItemContent>
								<SidebarItemTitle>SidebarItem</SidebarItemTitle>
							</SidebarItemContent>
						</SidebarItem>
					</PressProbe>
					<PressProbe label='PasswordInput eye'>
						<PasswordInput value='secret' onChange={() => undefined} />
					</PressProbe>
					<PressProbe label='Message onPress'>
						<Message onClick={() => undefined}>
							<MessageContainer>
								<MessageBody>Message</MessageBody>
							</MessageContainer>
						</Message>
					</PressProbe>
				</View>
			</Cell>
			<Cell name='Badge primary / secondary / danger'>
				<Badge variant='primary'>3</Badge>
				<Badge variant='secondary'>12</Badge>
				<Badge variant='danger'>99</Badge>
			</Cell>
			<Cell name='Avatar'>
				<Avatar url={mockAvatar('rocket.cat')} size='x36' />
				<Avatar url={mockAvatar('rocket.cat')} size='x24' rounded />
				<Avatar url={pngUrl} size='x36' />
				<AppAvatar url={avatarUrl} />
				<AppAvatar url='https://open.rocket.chat/avatar/ggazzo' size='x24' rounded />
			</Cell>
			<Cell name='AppAvatar formats (x36, x24, rounded x36, rounded x24)'>
				{avatarFormats.map(([label, url]) => (
					<View key={label} style={{ alignItems: 'center', gap: 4 }}>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
							<AppAvatar url={url} />
							<AppAvatar url={url} size='x24' />
							<AppAvatar url={url} rounded />
							<AppAvatar url={url} size='x24' rounded />
						</View>
						<RNText style={{ fontSize: 10 }}>{label}</RNText>
					</View>
				))}
			</Cell>
			<Cell name='Avatar real formats (x24 and x36 beside a title)'>
				{[['real user svg', realUserSvg], ['real room svg', realRoomSvg], ...Object.entries(svgVariants), ['large jpeg 1800x1200', undefined]].map(([label, xml]) => (
					<View key={label} style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
						{xml ? <SvgAvatar xml={trimSvg(xml)} size='x24' /> : <AppAvatar url={largeImageUrl} size='x24' />}
						{xml ? <SvgAvatar xml={trimSvg(xml)} /> : <AppAvatar url={largeImageUrl} />}
						<RNText style={{ fontSize: 12, flexShrink: 1 }}>{label}</RNText>
					</View>
				))}
			</Cell>
			<Cell name='Messages — text, markup, UiKit' column bleed>
					<Message>
						<MessageLeftContainer>
							<AppAvatar url={mockAvatar('rocket.cat')} />
						</MessageLeftContainer>
						<MessageContainer>
							<MessageHeader>
								<MessageName>Rocket Cat</MessageName>
								<MessageUsername>@rocket.cat</MessageUsername>
								<MessageTimestamp>12:34</MessageTimestamp>
							</MessageHeader>
							<MessageBody>Hello from native Fuselage</MessageBody>
						</MessageContainer>
					</Message>
					{markupSamples.map((sample) => {
						const md = parse(sample, { colors: true, emoticons: true, katex: { dollarSyntax: true, parenthesisSyntax: true } });
						return (
							<Message key={sample}>
								<MessageLeftContainer>
									<AppAvatar url={mockAvatar('rocket.cat')} />
								</MessageLeftContainer>
								<MessageContainer>
									<MessageHeader>
										<MessageName>Markup Bot</MessageName>
										<MessageTimestamp>12:35</MessageTimestamp>
									</MessageHeader>
									<View style={{ paddingVertical: 2 }}>
										<Markup tokens={md} />
									</View>
								</MessageContainer>
							</Message>
						);
					})}
					{mockMessages.filter((m) => m.md).map((m) => (
						<Message key={m._id}>
							<MessageLeftContainer>
								<AppAvatar url={mockAvatar(m.u.username ?? 'user')} />
							</MessageLeftContainer>
							<MessageContainer>
								<MessageHeader>
									<MessageName>{m.u.name || m.u.username}</MessageName>
									{m.u.username && <MessageUsername>@{m.u.username}</MessageUsername>}
									<MessageTimestamp>{new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</MessageTimestamp>
								</MessageHeader>
								<View style={{ paddingVertical: 2 }}>
									<Markup tokens={m.md!} />
								</View>
							</MessageContainer>
						</Message>
					))}
					{samplePayloads.map(({ name, blocks }) => (
						<Message key={name}>
							<MessageLeftContainer>
								<AppAvatar url={mockAvatar('apps.bot')} />
							</MessageLeftContainer>
							<MessageContainer>
								<MessageHeader>
									<MessageName>Apps Bot</MessageName>
									<MessageTimestamp>12:36</MessageTimestamp>
								</MessageHeader>
								<UiKitMessage blocks={blocks} onAction={(a) => console.log('uikit action', a)} />
							</MessageContainer>
						</Message>
					))}
			</Cell>
			<Cell name='message-parser AST'>
				<ParserAst />
			</Cell>
			<Cell name='Icon'>
				<Icon name='bell' size='x24' />
				<Icon name='check' size='x24' color='danger' />
			</Cell>
			<Cell name='Callout info / danger'>
				<Callout type='info' title='Heads up'>
					A converted frame
				</Callout>
				<Callout type='danger' title='Failed'>
					Something went wrong
				</Callout>
			</Cell>
			<Cell name='Banner'>
				<Banner title='Banner title'>Banner body</Banner>
			</Cell>
			<Cell name='Chip' presses={chip}>
				<Chip onPress={() => setChip((n) => n + 1)}>Chip</Chip>
			</Cell>
			<Cell name='Tag'>
				<Tag>@rocket.cat</Tag>
				<Tag variant='secondary-danger'>Admin</Tag>
			</Cell>
			<Cell name={`ToggleSwitch (checked: ${toggled})`}>
				<ToggleSwitch checked={toggled} onChange={() => setToggled((c) => !c)} aria-label='Toggle' />
				<ToggleSwitch checked disabled aria-label='Checked, disabled' />
			</Cell>
			<Cell name='Item row' presses={item}>
				<Item onPress={() => setItem((n) => n + 1)}>
					<ItemIcon>
						<Icon name='hash' size='x16' />
					</ItemIcon>
					<ItemContent>
						<ItemTitle>general</ItemTitle>
					</ItemContent>
					<ItemMeta>12:34</ItemMeta>
				</Item>
			</Cell>
			<Cell name='SidebarItem row' presses={sidebar}>
				<SidebarItem onPress={() => setSidebar((n) => n + 1)}>
					<SidebarItemContent>
						<SidebarItemTitle>random</SidebarItemTitle>
					</SidebarItemContent>
				</SidebarItem>
			</Cell>
			<Cell name='Contextualbar header + content (L4)'>
				<Contextualbar>
					<ContextualbarHeader>
						<ContextualbarTitle>Thread</ContextualbarTitle>
					</ContextualbarHeader>
					<ContextualbarContent>
						<MessageBody>Contextualbar content</MessageBody>
					</ContextualbarContent>
				</Contextualbar>
			</Cell>
			<Cell name='NavBar + NavBarSection (L5)'>
				<NavBar>
					<NavBarSection>
						<MessageName>Home</MessageName>
					</NavBarSection>
					<NavBarSection>
						<Icon name='bell' size='x20' />
					</NavBarSection>
				</NavBar>
			</Cell>
			<Cell name={`CheckBox (checked: ${checked})`}>
				<CheckBox
					checked={checked}
					onChange={() => setChecked((c) => !c)}
					aria-label='Check'
				/>
			</Cell>
			<Cell name='Forms — TextInput, PasswordInput, TextAreaInput, NumberInput'>
				<View style={{ gap: 12, width: '100%' }}>
					<Field>
						<FieldLabel>Username</FieldLabel>
						<FieldRow>
							<TextInput placeholder='Enter username' />
						</FieldRow>
						<FieldHint>Your Rocket.Chat username</FieldHint>
					</Field>
					<Field>
						<FieldLabel>Password</FieldLabel>
						<FieldRow>
							<PasswordInput placeholder='Enter password' />
						</FieldRow>
					</Field>
					<Field>
						<FieldLabel>Description</FieldLabel>
						<FieldRow>
							<TextAreaInput placeholder='Enter description' rows={3} />
						</FieldRow>
					</Field>
					<Field>
						<FieldLabel>Port number</FieldLabel>
						<FieldRow>
							<NumberInput placeholder='3000' />
						</FieldRow>
					</Field>
				</View>
			</Cell>
		</>
	);
}


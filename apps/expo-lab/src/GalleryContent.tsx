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
	SidebarItemAvatarWrapper,
	SidebarItemBadge,
	SidebarItemCol,
	SidebarItemContent,
	SidebarItemIcon,
	SidebarItemRow,
	SidebarItemTimestamp,
	SidebarItemTitle,
	Tag,
	ToggleSwitch,
	Box,
	Divider,
	ProgressBar,
	RadioButton,
	Skeleton,
	Throbber,
	StatusBullet,
	CodeSnippet,
	Table,
	TableHead,
	TableBody,
	TableRow,
	TableCell,
	Tabs,
	TabsItem,
	Card,
	CardBody,
	CardCol,
	CardControls,
	CardHeader,
	CardRow,
	CardTitle,
	Stack,
	FramedIcon,
	Label,
	Modal,
	Option,
	Pagination,
	Slider,
	Text,
	Tile,
	ToastBar,
	Tooltip,
	CardGrid,
	CardGroup,
} from '@rocket.chat/fuselage';
import { UiKitMessage } from '@rocket.chat/fuselage-ui-kit';
import { Markup } from '@rocket.chat/gazzodown';
import { parse, type Root } from '@rocket.chat/message-parser';
import { Component, useState, type ReactNode } from 'react';
import { Platform, Text as RNText, View } from 'react-native';

import { AppAvatar, SvgAvatar, trimSvg } from './AppAvatar';
import { largeImageUrl, realRoomSvg, realUserSvg, svgVariants } from './avatarSamples';
import { gradientJpeg, gradientPng, letterAvatars } from './mockAvatars';
import { mockAvatar, mockMessages } from './mockData';
import { samplePayloads } from './uikit/payloads';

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
// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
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

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function Cell({
	name,
	children,
	presses,
	throws,
	column,
	bleed,
}: {
	name: string;
	children: ReactNode;
	presses?: number;
	throws?: boolean;
	column?: boolean;
	bleed?: boolean;
}) {
	if (only && !only.some((part: string) => name.includes(part))) return null;

	let probed: ReactNode;
	if (throws && skipThrowing) {
		probed = <RNText style={{ fontSize: 12, color: 'crimson' }}>throws natively on a DOM tag (skipped)</RNText>;
	} else if (column) {
		probed = <View style={{ gap: 2, marginHorizontal: bleed ? -16 : 0 }}>{children}</View>;
	} else {
		probed = <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{children}</View>;
	}

	return (
		<View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#ddd' }}>
			<RNText style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>
				{name}
				{presses === undefined ? '' : ` | presses: ${presses}`}
			</RNText>
			<Probe>{probed}</Probe>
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

const astSamples = [
	'Shipping the **build** now, _carefully_ with `yarn build`.',
	'See https://rocket.chat and ask @ada.lovelace in #general',
	'- one\n- two',
	'> quoted\nreply :tada:',
];

// One node type per line, children indented
const astLines = (nodes: Root | readonly unknown[], depth = 0): string[] =>
	nodes.flatMap((node) => {
		const { type, value } = node as { type: string; value: unknown };
		let children: string[] = [];
		if (Array.isArray(value)) children = astLines(value, depth + 1);
		else if (typeof value === 'object' && value !== null && 'type' in value) children = astLines([value], depth + 1);
		const leaf = typeof value === 'string' ? ` "${value}"` : '';
		return [`${'  '.repeat(depth)}${type}${leaf}`, ...children];
	});

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ParserAst() {
	return (
		<View style={{ gap: 8 }}>
			{astSamples.map((sample) => (
				<View key={sample}>
					<RNText style={{ fontSize: 11, fontWeight: 'bold' }}>{JSON.stringify(sample)}</RNText>
					<RNText style={{ fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
						{astLines(parse(sample)).join('\n')}
					</RNText>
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
	'[Rocket.Chat](https://rocket.chat) link test',
	'inline `code` and **bold `code`**',
	'![Logo](https://open.rocket.chat/images/logo/android-chrome-192x192.png)',
];

const sharingPlan: { status: string; label: string; detail: string }[] = [
	{ status: '✅', label: 'Fuselage 88%', detail: '10 native twins, 18 Tamagui, 34 Box-path, 11 web-only (9 overlay + 2 DOM-only)' },
	{
		status: '✅',
		label: 'UiKit 100%',
		detail:
			'NativeSurfaceRenderer: 55 methods — every block/element type. Server-dependent (video_conf, server selects) render as placeholders',
	},
	{
		status: '✅',
		label: 'Gazzodown 95%',
		detail:
			'Markup.native.tsx + InlineElements; bold/italic/links/code/headings/lists/mentions/emoji/spoiler/tables/inline images. Only KaTeX missing',
	},
	{ status: '✅', label: 'Box.native.tsx', detail: 'View/Text/Pressable/TextInput/Image + a(Linking)/code(mono)/img(RN Image)' },
	{ status: '✅', label: 'CheckBox/ToggleSwitch/InputBox', detail: '.native.tsx twins with tokens and a11y' },
	{ status: '✅', label: 'Modal/Slider/ToastBar .native.tsx', detail: 'RN Modal, tap-to-set slider, toast with variants' },
	{ status: '✅', label: 'CardGrid/CardGroup/Sidebar → Box', detail: 'Already use Box or converted. Sidebar sub-files still raw HTML' },
	{
		status: '🔒',
		label: '9 overlay-blocked',
		detail: 'Select, MultiSelect, PaginatedSelect, AutoComplete, Menu, Dropdown, Options, Popover, PositionAnimated',
	},
	{ status: '🔒', label: '2 DOM-only', detail: 'Scrollable (custom scrollbar CSS), PaletteStyleTag (style injection portal)' },
	{ status: '✅', label: 'UiKit: Video/Carousel/TaskCard/VideoConf', detail: 'All done — native implementations in src/native/blocks/' },
	{
		status: '✅',
		label: 'Gazzodown: Tables + Inline images',
		detail: 'Real table rendering + RN Image. Only KaTeX still missing (needs native math renderer)',
	},
];

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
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
				Box maps a/code/img tags. UiKit has native renderer. Gazzodown has Markup.native.tsx.
			</RNText>
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function Content() {
	const [button, setButton] = useState(0);
	const [chip, setChip] = useState(0);
	const [item, setItem] = useState(0);
	const [sidebar, setSidebar] = useState(0);
	const [checked, setChecked] = useState(false);
	const [toggled, setToggled] = useState(true);
	const [radio, setRadio] = useState(0);
	const [tab, setTab] = useState(0);
	const [slider, setSlider] = useState(50);
	const [modalOpen, setModalOpen] = useState(false);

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
						<Message onPress={() => undefined}>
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
				{[
					['real user svg', realUserSvg],
					['real room svg', realRoomSvg],
					...Object.entries(svgVariants),
					['large jpeg 1800x1200', undefined],
				].map(([label, xml]) => (
					<View key={label} style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
						{xml ? <SvgAvatar xml={trimSvg(xml)} size='x24' /> : <AppAvatar url={largeImageUrl} size='x24' />}
						{xml ? <SvgAvatar xml={trimSvg(xml)} /> : <AppAvatar url={largeImageUrl} />}
						<RNText style={{ fontSize: 12, flexShrink: 1 }}>{label}</RNText>
					</View>
				))}
			</Cell>
			<Cell name='Messages — text, markup, UiKit' column bleed>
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
				{mockMessages
					.filter((m) => m.md)
					.map((m) => (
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
			<Cell name='Sidebar — extended view' presses={sidebar} column bleed>
				<SidebarItem selected onPress={() => setSidebar((n) => n + 1)}>
					<SidebarItemAvatarWrapper>
						<AppAvatar url={mockAvatar('general')} size='x24' />
					</SidebarItemAvatarWrapper>
					<SidebarItemCol>
						<SidebarItemRow>
							<SidebarItemIcon icon='hash' />
							<SidebarItemTitle unread>general</SidebarItemTitle>
							<SidebarItemTimestamp>12:34</SidebarItemTimestamp>
						</SidebarItemRow>
						<SidebarItemRow>
							<SidebarItemContent>rafael: Release notes are up</SidebarItemContent>
							<SidebarItemBadge variant='primary'>3</SidebarItemBadge>
						</SidebarItemRow>
					</SidebarItemCol>
				</SidebarItem>
				<SidebarItem onPress={() => setSidebar((n) => n + 1)}>
					<SidebarItemCol>
						<SidebarItemRow>
							<SidebarItemIcon icon='lock' />
							<SidebarItemTitle>engineering</SidebarItemTitle>
							<SidebarItemTimestamp>11:02</SidebarItemTimestamp>
						</SidebarItemRow>
						<SidebarItemRow>
							<SidebarItemContent>maria: Looks good, approved</SidebarItemContent>
						</SidebarItemRow>
					</SidebarItemCol>
				</SidebarItem>
				<SidebarItem highlighted onPress={() => setSidebar((n) => n + 1)}>
					<SidebarItemCol>
						<SidebarItemRow>
							<SidebarItemIcon icon='balloon' highlighted />
							<SidebarItemTitle unread>random</SidebarItemTitle>
							<SidebarItemTimestamp>09:15</SidebarItemTimestamp>
						</SidebarItemRow>
						<SidebarItemRow>
							<SidebarItemContent>carlos: Can we move the launch?</SidebarItemContent>
							<SidebarItemBadge variant='danger'>12</SidebarItemBadge>
						</SidebarItemRow>
					</SidebarItemCol>
				</SidebarItem>
				<SidebarItem onPress={() => setSidebar((n) => n + 1)}>
					<SidebarItemAvatarWrapper>
						<AppAvatar url={mockAvatar('rocket.cat')} size='x24' />
					</SidebarItemAvatarWrapper>
					<SidebarItemCol>
						<SidebarItemRow>
							<SidebarItemTitle>rocket.cat</SidebarItemTitle>
							<SidebarItemTimestamp>yesterday</SidebarItemTimestamp>
						</SidebarItemRow>
						<SidebarItemRow>
							<SidebarItemContent>Thanks for the update!</SidebarItemContent>
						</SidebarItemRow>
					</SidebarItemCol>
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
			<Cell name='Box element mapping (a / code / img)'>
				<View style={{ gap: 8, width: '100%' }}>
					<Box is='a' href='https://rocket.chat'>
						Link via Box is=a
					</Box>
					<Box is='code'>monospace via Box is=code</Box>
					<Box is='img' src={pngUrl} alt='Logo' width={48} height={48} />
					<View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
						<Box is='span'>span text</Box>
						<Box is='strong'>strong text</Box>
						<Box is='em'>em text</Box>
					</View>
				</View>
			</Cell>
			<Cell name={`CheckBox (checked: ${checked})`}>
				<CheckBox checked={checked} onChange={() => setChecked((c) => !c)} aria-label='Check' />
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
			<Cell name='Divider'>
				<Divider />
			</Cell>
			<Cell name='ProgressBar 25 / 65 / 100'>
				<View style={{ gap: 8, width: '100%' }}>
					<ProgressBar percentage={25} />
					<ProgressBar percentage={65} />
					<ProgressBar percentage={100} />
				</View>
			</Cell>
			<Cell name={`RadioButton (selected: ${radio})`}>
				<View style={{ flexDirection: 'row', gap: 12 }}>
					{[0, 1, 2].map((i) => (
						<RadioButton key={i} checked={radio === i} onChange={() => setRadio(i)} />
					))}
				</View>
			</Cell>
			<Cell name='Skeleton rect / circle'>
				<View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
					<Skeleton variant='rect' width={200} height={16} />
					<Skeleton variant='circle' width={36} height={36} />
				</View>
			</Cell>
			<Cell name='Throbber'>
				<Throbber />
			</Cell>
			<Cell name='StatusBullet online / busy / away / offline'>
				<View style={{ flexDirection: 'row', gap: 12 }}>
					<StatusBullet status='online' />
					<StatusBullet status='busy' />
					<StatusBullet status='away' />
					<StatusBullet status='offline' />
				</View>
			</Cell>
			<Cell name='CodeSnippet'>
				<CodeSnippet>const x = 42;</CodeSnippet>
			</Cell>
			<Cell name='Table'>
				<Table>
					<TableHead>
						<TableRow>
							<TableCell>Name</TableCell>
							<TableCell>Role</TableCell>
							<TableCell>Status</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						<TableRow>
							<TableCell>Ada</TableCell>
							<TableCell>Admin</TableCell>
							<TableCell>Online</TableCell>
						</TableRow>
						<TableRow>
							<TableCell>Linus</TableCell>
							<TableCell>User</TableCell>
							<TableCell>Away</TableCell>
						</TableRow>
					</TableBody>
				</Table>
			</Cell>
			<Cell name={`Tabs (active: ${tab})`}>
				<Tabs>
					{['One', 'Two', 'Three'].map((label, i) => (
						<TabsItem key={label} selected={tab === i} onPress={() => setTab(i)}>
							{label}
						</TabsItem>
					))}
				</Tabs>
			</Cell>
			<Cell name='Card vertical'>
				<Card>
					<CardHeader>
						<CardTitle>Marketplace App</CardTitle>
					</CardHeader>
					<CardBody>A sample card with header, body, and controls.</CardBody>
					<CardControls>
						<Button variant='secondary'>Details</Button>
						<Button variant='primary'>Install</Button>
					</CardControls>
				</Card>
			</Cell>
			<Cell name='Card horizontal'>
				<Card horizontal>
					<CardCol>
						<CardRow>
							<CardHeader>
								<CardTitle variant='h5'>Horizontal Card</CardTitle>
							</CardHeader>
						</CardRow>
					</CardCol>
					<CardControls>
						<Button variant='secondary'>Action</Button>
					</CardControls>
				</Card>
			</Cell>
			<Cell name='CardGroup vertical'>
				<CardGroup vertical>
					<Card>
						<CardBody>Card A</CardBody>
					</Card>
					<Card>
						<CardBody>Card B</CardBody>
					</Card>
				</CardGroup>
			</Cell>
			<Cell name='CardGrid'>
				<CardGrid>
					<Card>
						<CardBody>Grid 1</CardBody>
					</Card>
					<Card>
						<CardBody>Grid 2</CardBody>
					</Card>
					<Card>
						<CardBody>Grid 3</CardBody>
					</Card>
				</CardGrid>
			</Cell>
			<Cell name='Stack row / column'>
				<Stack direction='row' gap={8} align='center'>
					<Badge variant='primary'>A</Badge>
					<Badge variant='secondary'>B</Badge>
					<Badge variant='danger'>C</Badge>
				</Stack>
				<Stack direction='column' gap={4}>
					<Tag>Row 1</Tag>
					<Tag>Row 2</Tag>
					<Tag>Row 3</Tag>
				</Stack>
			</Cell>
			<Cell name='Label'>
				<Label>Username</Label>
				<Label required>Email</Label>
				<Label disabled>Disabled field</Label>
			</Cell>
			<Cell name='Option'>
				<Option label='General' icon='hash' />
				<Option label='Selected' icon='check' selected />
				<Option label='With badge' icon='bell' badge={<Badge variant='danger'>3</Badge>} />
			</Cell>
			<Cell name='FramedIcon'>
				<FramedIcon icon='bell' info />
				<FramedIcon icon='check' success />
				<FramedIcon icon='warning' warning />
				<FramedIcon icon='circle-cross' danger />
				<FramedIcon icon='info-circled' neutral />
			</Cell>
			<Cell name='Tile'>
				<Tile>
					<RNText>Default tile (elevation 1)</RNText>
				</Tile>
				<Tile elevation='2'>
					<RNText>Elevated tile</RNText>
				</Tile>
			</Cell>
			<Cell name='Tooltip'>
				<Tooltip placement='top-start'>This is a tooltip</Tooltip>
			</Cell>
			<Cell name='Text heading / paragraph'>
				<Text is='h3'>Heading 3</Text>
				<Text is='p'>Paragraph of body text renders through Box.</Text>
				<Text is='span' fontScale='micro'>
					Micro text
				</Text>
			</Cell>
			<Cell name='Pagination'>
				<Pagination count={200} current={0} itemsPerPage={25} onSetCurrent={() => undefined} onSetItemsPerPage={() => undefined} />
			</Cell>
			<Cell name={`Slider (${slider})`}>
				<Slider value={slider} onChange={setSlider} minValue={0} maxValue={100} />
			</Cell>
			<Cell name='ToastBar'>
				<ToastBar>Upload complete</ToastBar>
				<ToastBar variant='success'>Saved successfully</ToastBar>
				<ToastBar variant='error' onClose={() => undefined}>
					Something failed
				</ToastBar>
			</Cell>
			<Cell name='Modal'>
				<Button variant='primary' onPress={() => setModalOpen(true)}>
					Open Modal
				</Button>
				<Modal open={modalOpen} onClose={() => setModalOpen(false)}>
					<Modal.Header>
						<Modal.Title>Sample Modal</Modal.Title>
						<Modal.Close onPress={() => setModalOpen(false)} />
					</Modal.Header>
					<Modal.Content>
						<RNText>Modal content renders via RN Modal component.</RNText>
					</Modal.Content>
					<Modal.Footer>
						<Button variant='secondary' onPress={() => setModalOpen(false)}>
							Cancel
						</Button>
						<Button variant='primary' onPress={() => setModalOpen(false)}>
							Confirm
						</Button>
					</Modal.Footer>
				</Modal>
			</Cell>
		</>
	);
}

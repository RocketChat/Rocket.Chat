import {
	MarkupTable,
	MarkupTableCell,
	MarkupTableRow,
	Message,
	MessageBody,
	MessageContainer,
	MessageDivider,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageNameContainer,
	MessageSystem,
	MessageSystemBlock,
	MessageSystemBody,
	MessageSystemContainer,
	MessageSystemName,
	MessageSystemTimestamp,
	MessageTimestamp,
	MessageUsername,
	ThreadMessage,
	ThreadMessageBody,
	ThreadMessageContainer,
	ThreadMessageIconThread,
	ThreadMessageOrigin,
	ThreadMessageRow,
} from '@rocket.chat/fuselage';
import { Markup } from '@rocket.chat/gazzodown';
import { parse, type Root } from '@rocket.chat/message-parser';
import { Platform, Text as RNText, View } from 'react-native';

import { AppAvatar } from './AppAvatar';
import { useTheme } from './chat/theme';
import { Cell } from './GalleryContent';
import { mockAvatar, mockMessages } from './mockData';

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

function ParserAst() {
	const theme = useTheme();
	return (
		<View style={{ gap: 8 }}>
			{astSamples.map((sample) => (
				<View key={sample}>
					<RNText style={{ fontSize: 11, fontWeight: 'bold', color: theme.font.default }}>{JSON.stringify(sample)}</RNText>
					<RNText style={{ fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', color: theme.font.secondaryInfo }}>
						{astLines(parse(sample)).join('\n')}
					</RNText>
				</View>
			))}
		</View>
	);
}

const markupSamples = [
	'Here is the on-call rota:\n| Day | Person |\n| :-- | --: |\n| Monday | Marcus |\n| Tuesday | Alex |\nSwap if you need to.',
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

// oxlint-disable-next-line react/no-multi-comp -- internal helper
export function MarkdownContent() {
	return (
		<>
			<Cell name='Messages — text, markup' column bleed>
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
			</Cell>
			<Cell name='MarkupTable'>
				<MarkupTable
					head={
						<MarkupTableRow>
							<MarkupTableCell>Name</MarkupTableCell>
							<MarkupTableCell align='center'>Status</MarkupTableCell>
							<MarkupTableCell align='end'>Count</MarkupTableCell>
						</MarkupTableRow>
					}
				>
					<MarkupTableRow>
						<MarkupTableCell>Alpha</MarkupTableCell>
						<MarkupTableCell align='center'>Done</MarkupTableCell>
						<MarkupTableCell align='end'>12</MarkupTableCell>
					</MarkupTableRow>
					<MarkupTableRow tinted>
						<MarkupTableCell>Beta</MarkupTableCell>
						<MarkupTableCell align='center'>Pending</MarkupTableCell>
						<MarkupTableCell align='end'>3</MarkupTableCell>
					</MarkupTableRow>
				</MarkupTable>
			</Cell>
			<Cell name='message-parser AST'>
				<ParserAst />
			</Cell>
			<Cell name='MessageDivider / MessageDivider unread' column bleed>
				<MessageDivider>May 24, 2020</MessageDivider>
				<MessageDivider unreadLabel='Unread'>Today</MessageDivider>
			</Cell>
			<Cell name='MessageSystem / MessageSystemBlock' column bleed>
				<MessageSystem>
					<MessageLeftContainer>
						<AppAvatar url={mockAvatar('ada.lovelace')} size='x24' />
					</MessageLeftContainer>
					<MessageSystemContainer>
						<MessageSystemBlock>
							<MessageNameContainer>
								<MessageSystemName>Ada Lovelace</MessageSystemName>
							</MessageNameContainer>
							<MessageSystemBody>added rocket.cat to the channel</MessageSystemBody>
							<MessageSystemTimestamp>12:00 PM</MessageSystemTimestamp>
						</MessageSystemBlock>
					</MessageSystemContainer>
				</MessageSystem>
			</Cell>
			<Cell name='ThreadMessage' column bleed>
				<ThreadMessage>
					<ThreadMessageRow>
						<MessageLeftContainer>
							<ThreadMessageIconThread />
						</MessageLeftContainer>
						<ThreadMessageContainer>
							<ThreadMessageOrigin>Can we move the launch to Thursday?</ThreadMessageOrigin>
						</ThreadMessageContainer>
					</ThreadMessageRow>
					<ThreadMessageRow>
						<MessageLeftContainer>
							<AppAvatar url={mockAvatar('rocket.cat')} size='x24' />
						</MessageLeftContainer>
						<ThreadMessageContainer>
							<ThreadMessageBody>Thursday works for me.</ThreadMessageBody>
						</ThreadMessageContainer>
					</ThreadMessageRow>
				</ThreadMessage>
			</Cell>
		</>
	);
}

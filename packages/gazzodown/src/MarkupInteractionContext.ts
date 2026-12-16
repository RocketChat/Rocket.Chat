import type { MessageMention } from '@rocket.chat/core-typings';
import type * as MessageParser from '@rocket.chat/message-parser';
import type { AriaAttributes, FormEvent, UIEvent } from 'react';
import { createContext } from 'react';

export type UserMention = MessageMention;
export type ChannelMention = MessageMention;

type MarkupInteractionContextValue = {
	detectEmoji?: (text: string) => { name: string; className: string; image?: string; content: string }[];
	/** Must have exactly one capturing group: matches are the odd items of `String.prototype.split`. */
	highlightRegex?: () => RegExp;
	/** Must have exactly one capturing group: matches are the odd items of `String.prototype.split`. */
	markRegex?: () => RegExp;
	onTaskChecked?: (task: MessageParser.Task) => ((e: FormEvent) => void) | undefined;
	resolveUserMention?: (mention: string) => MessageMention | undefined;
	onUserMentionClick?: (mentionedUser: MessageMention) => ((e: UIEvent) => void) | undefined;
	onUserMentionHover?: (mentionedUser: MessageMention) => ((e: UIEvent) => void) | undefined;
	resolveChannelMention?: (mention: string) => MessageMention | undefined;
	onChannelMentionClick?: (mentionedChannel: MessageMention) => ((e: UIEvent) => void) | undefined;
	convertAsciiToEmoji?: boolean;
	useEmoji?: boolean;
	useRealName?: boolean;
	isMobile?: boolean;
	ownUserId?: string | null;
	showMentionSymbol?: boolean;
	triggerProps?: AriaAttributes;
	language?: string;
};

export const MarkupInteractionContext = createContext<MarkupInteractionContextValue>({});

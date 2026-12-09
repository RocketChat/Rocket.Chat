import { createContext } from 'react';

export type MentionTarget = { kind: 'user' | 'channel'; name: string };

export type UserMention = { username?: string };
export type ChannelMention = { name?: string };

type MarkupInteractionContextValue = {
	onMention?: (target: MentionTarget) => void;
	mentions?: ReadonlyArray<{ username?: string }>;
	channels?: ReadonlyArray<{ name?: string }>;
};

export const MarkupInteractionContext = createContext<MarkupInteractionContextValue>({});

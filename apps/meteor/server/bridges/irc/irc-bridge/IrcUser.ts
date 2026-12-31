import type { IUser } from '@rocket.chat/core-typings';

export type IrcUser = IUser & {
	profile?: { irc?: { fromIRC?: boolean; nick?: string; username?: string } };
};

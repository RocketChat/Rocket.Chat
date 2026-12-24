import type { IMessage } from '@rocket.chat/core-typings';

/**
 * The mentions of a message, which go unencrypted for the server to notify the mentioned users.
 *
 * @param usernamePattern the `UTF8_User_Names_Validation` setting
 */
export const getE2EMentions = (msg: string, usernamePattern: string): NonNullable<IMessage['e2eMentions']> => {
	const name = `${usernamePattern}(@(${usernamePattern}))?`;
	const withoutLinks = msg.replace(/\[[^\]]*\]\([^)]+\)/g, '');
	const find = (mention: string) => (withoutLinks.match(new RegExp(`(^|\\s|>)${mention}`, 'gm')) ?? []).map((match) => match.trim());

	return {
		e2eUserMentions: find(`@(${name}(:([0-9a-zA-Z-_.]+))?)`),
		e2eChannelMentions: find(`#(${name})`),
	};
};

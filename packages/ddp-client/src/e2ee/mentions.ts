import type { IMessage } from '@rocket.chat/core-typings';

// Nothing else of the message may go unencrypted, whatever the pattern matches.
const isMention = (match: string) => /^>?[@#]\S+$/.test(match);

// Works on what precedes each `)`, so that an unfinished link does not make the search slow.
const removeLinks = (msg: string): string => {
	const parts = msg.split(')');
	const last = parts.pop();
	const kept = parts.map((part) => {
		const start = part.search(/\[[^[\]]*\]\([\s\S]/);
		return start < 0 ? `${part})` : part.slice(0, start);
	});
	return kept.join('') + last;
};

/**
 * The mentions of a message, which go unencrypted for the server to notify the mentioned users.
 *
 * @param usernamePattern the `UTF8_User_Names_Validation` setting
 */
export const getE2EMentions = (msg: string, usernamePattern: string): NonNullable<IMessage['e2eMentions']> => {
	const name = `${usernamePattern}(@(${usernamePattern}))?`;
	const withoutLinks = removeLinks(msg);
	const find = (mention: string) =>
		(withoutLinks.match(new RegExp(`(^|\\s|>)${mention}`, 'gm')) ?? []).map((match) => match.trim()).filter(isMention);

	return {
		e2eUserMentions: find(`@(${name}(:([0-9a-zA-Z-_.]+))?)`),
		e2eChannelMentions: find(`#(${name})`),
	};
};

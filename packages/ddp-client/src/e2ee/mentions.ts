import type { IMessage } from '@rocket.chat/core-typings';

// Nothing else of the message may go unencrypted, whatever the pattern matches.
const isMention = (match: string) => /^>?[@#]\S+$/.test(match);

// Looks for the end of each link only once, so that unfinished links do not make the search slow.
const removeLinks = (msg: string): string => {
	const linkStart = /\[[^[\]]*\]\(/g;
	let kept = '';
	let from = 0;
	for (let match = linkStart.exec(msg); match; match = linkStart.exec(msg)) {
		const end = msg.indexOf(')', linkStart.lastIndex);
		if (end < 0) {
			break;
		}
		if (end > linkStart.lastIndex) {
			kept += msg.slice(from, match.index);
			from = end + 1;
			linkStart.lastIndex = from;
		}
	}
	return kept + msg.slice(from);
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

import type { IMessage } from '@rocket.chat/core-typings';

// Nothing else of the message may go unencrypted, whatever the pattern matches.
const isMention = (match: string) => /^>?[@#]\S+$/.test(match);

const findFirstUnclosedBracket = (text: string): number => {
	let first = -1;
	let closed = 0;
	for (let index = text.length - 1; index >= 0; index--) {
		if (text[index] === ']') {
			closed++;
		} else if (text[index] === '[' && closed > 0) {
			closed--;
		} else if (text[index] === '[') {
			first = index;
		}
	}
	return first;
};

// A title can have brackets and line breaks, as in the message parser. Brackets closed before the title are not part of it.
const findTitleStart = (textWithCode: string): number => {
	const text = textWithCode.replace(/`[^`\n]+`/g, (code) => ' '.repeat(code.length));
	const lastLabelEnd = text.lastIndexOf('] [');
	const isSeparateLabel = lastLabelEnd >= 0 && !text.includes(']', lastLabelEnd + 3);
	return Math.max(findFirstUnclosedBracket(text), text.indexOf('[', isSeparateLabel ? lastLabelEnd + 1 : 0));
};

// Reads each part of the message only once, so that unfinished links do not make the search slow.
const removeLinks = (msg: string): string => {
	let kept = '';
	let keptUntil = 0;
	let from = 0;
	for (let titleEnd = msg.indexOf(']('); titleEnd >= 0; titleEnd = msg.indexOf('](', from)) {
		const urlStart = titleEnd + 2;
		const titleStart = findTitleStart(msg.slice(from, titleEnd));
		if (titleStart < 0 || msg[urlStart] === ')') {
			from = urlStart;
			continue;
		}
		const end = msg.indexOf(')', urlStart);
		if (end < 0) {
			break;
		}
		kept += msg.slice(keptUntil, from + titleStart);
		from = end + 1;
		keptUntil = from;
	}
	return kept + msg.slice(keptUntil);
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

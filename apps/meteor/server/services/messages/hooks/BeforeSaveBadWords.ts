import type { IMessage } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { escapeRegExp } from '@rocket.chat/tools';
import type BadWordsFilter from 'bad-words';

// Bad words are matched as literal text, never as patterns
const escapeBadWord = (word: string) => escapeRegExp(word).replace(/\\([-=!:])/g, '$1');

const masksGoodWord = (badWord: string, goodWords: string[]) => {
	const matcher = new RegExp(`^(?:${escapeBadWord(badWord)})$`, 'iu');
	return goodWords.some((goodWord) => matcher.test(goodWord));
};

export class BeforeSaveBadWords {
	badWords: BadWordsFilter | null = null;

	badWordsRegex: RegExp | null = null;

	protected logger: Logger;

	constructor() {
		this.logger = new Logger('BadWordsFilter');
	}

	async configure(badWordsList?: string, goodWordsList?: string) {
		const { default: Filter } = await import('bad-words');
		const badWords =
			badWordsList
				?.split(',')
				.map((word) => word.trim())
				.filter(Boolean) || [];
		const goodWords = goodWordsList?.length ? goodWordsList.split(',').map((word) => word.trim()) : [];

		const options = {
			list: badWords,
			// library definition does not allow optional definition
			exclude: undefined,
			splitRegex: undefined,
			placeHolder: undefined,
			regex: undefined,
			replaceRegex: undefined,
			emptyList: undefined,
		};

		this.badWords = new Filter(options);

		this.badWordsRegex = null;
		try {
			// Good words are never masked
			const regexWords = badWords.filter((word) => !masksGoodWord(word, goodWords));
			if (regexWords.length) {
				this.badWordsRegex = new RegExp(`(?<=^|[\\p{P}\\p{Z}])(${regexWords.map(escapeBadWord).join('|')})(?=$|[\\p{P}\\p{Z}])`, 'gmiu');
			}
		} catch (err) {
			this.logger.error({ msg: 'Error when initializing bad words filter', err });
		}

		if (goodWords.length) {
			this.badWords.removeWords(...goodWords);
		}
	}

	disable() {
		this.badWords = null;
		this.badWordsRegex = null;
	}

	async filterBadWords({ message }: { message: IMessage }): Promise<IMessage> {
		if (!message.msg || !this.badWords) {
			return message;
		}

		try {
			message.msg = this.badWords.clean(message.msg);
		} catch (error) {
			// ignore
		} finally {
			if (this.badWordsRegex) {
				message.msg = message.msg.replace(this.badWordsRegex, (match) => '*'.repeat(match.length));
			}
		}

		return message;
	}
}

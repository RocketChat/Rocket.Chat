import { randomInt } from 'node:crypto';

import { wordlist } from '../../../lib/wordList';

const ADDRESS_WORDS = 3;

/** A new address for a link: random words that say nothing about the link's title or its room. */
export const generateConferenceLinkAddress = (): string =>
	Array.from({ length: ADDRESS_WORDS }, () => wordlist[randomInt(wordlist.length)]).join('-');

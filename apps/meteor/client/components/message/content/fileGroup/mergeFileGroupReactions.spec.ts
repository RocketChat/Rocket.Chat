import type { IMessage } from '@rocket.chat/core-typings';

import { mergeFileGroupReactions } from './mergeFileGroupReactions';

const message = (reactions?: IMessage['reactions']) => ({ reactions }) as IMessage;

it('should combine the reactions of every message, counting each user once per emoji', () => {
	expect(
		mergeFileGroupReactions([
			message({ ':smile:': { usernames: ['alice'] } }),
			message(),
			message({ ':smile:': { usernames: ['alice', 'bob'] }, ':tada:': { usernames: ['carol'] } }),
		]),
	).toEqual({
		':smile:': { usernames: ['alice', 'bob'] },
		':tada:': { usernames: ['carol'] },
	});
});

it('should have no reactions when no message has any', () => {
	expect(mergeFileGroupReactions([message(), message({})])).toEqual({});
});

// `BaseRaw` participates in a circular import that leaves it uninitialized when this module is loaded
// directly by jest. Only its constructor matters here, so it is stubbed out.
jest.mock('./BaseRaw', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- must be registered before the modules under test are loaded
import { MessagesRaw } from './Messages';
// oxlint-disable-next-line import-x/first -- must be registered before the modules under test are loaded
import { buildRemoveReactionPipeline } from './removeReactionPipeline';
// oxlint-disable-next-line import-x/first -- must be registered before the modules under test are loaded
import { RoomsRaw } from './Rooms';

describe('buildRemoveReactionPipeline', () => {
	it('should target the requested field path', () => {
		const msgPipeline = buildRemoveReactionPipeline('reactions', ':thumbsup:', 'alice');
		const roomPipeline = buildRemoveReactionPipeline('lastMessage.reactions', ':thumbsup:', 'alice');

		expect(msgPipeline).toHaveLength(1);
		expect(Object.keys(msgPipeline[0].$set)).toEqual(['reactions']);
		expect(Object.keys(roomPipeline[0].$set)).toEqual(['lastMessage.reactions']);
		expect(msgPipeline[0].$set.reactions.$let.vars.updated.$filter.input.$map.input.$objectToArray.$ifNull[0]).toBe('$reactions');
		expect(roomPipeline[0].$set['lastMessage.reactions'].$let.vars.updated.$filter.input.$map.input.$objectToArray.$ifNull[0]).toBe(
			'$lastMessage.reactions',
		);
	});

	it('should wrap username and reaction values in $literal so $-prefixed strings are not evaluated as field paths', () => {
		const [stage] = buildRemoveReactionPipeline('reactions', ':thumbsup:', '$alice');
		const filterNode = stage.$set.reactions.$let.vars.updated.$filter;
		const mapCond = filterNode.input.$map.in.$cond;
		const usernameFilterCond = mapCond[1].v.$mergeObjects[1].usernames.$filter.cond;

		expect(mapCond[0]).toEqual({ $eq: ['$$entry.k', { $literal: ':thumbsup:' }] });
		expect(usernameFilterCond).toEqual({ $ne: ['$$u', { $literal: '$alice' }] });
		expect(filterNode.cond.$or[0]).toEqual({ $ne: ['$$entry.k', { $literal: ':thumbsup:' }] });
	});
});

describe('MessagesRaw atomic reaction methods', () => {
	const setupModel = () => {
		const findOneAndUpdate = jest.fn().mockResolvedValue(null);
		const model = new MessagesRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'findOneAndUpdate', { value: findOneAndUpdate });
		return { model, findOneAndUpdate };
	};

	it('addReaction should atomically $addToSet guarded by $ne in the query', async () => {
		const { model, findOneAndUpdate } = setupModel();

		await model.addReaction('msg-1', ':thumbsup:', 'alice');

		expect(findOneAndUpdate).toHaveBeenCalledWith(
			{ '_id': 'msg-1', 'reactions.:thumbsup:.usernames': { $ne: 'alice' } },
			{ $addToSet: { 'reactions.:thumbsup:.usernames': 'alice' } },
			{ returnDocument: 'after' },
		);
	});

	it('removeReaction should use findOneAndUpdate with an atomic pipeline guarded by username membership', async () => {
		const { model, findOneAndUpdate } = setupModel();

		await model.removeReaction('msg-1', ':thumbsup:', 'alice');

		expect(findOneAndUpdate).toHaveBeenCalledWith(
			{ '_id': 'msg-1', 'reactions.:thumbsup:.usernames': 'alice' },
			buildRemoveReactionPipeline('reactions', ':thumbsup:', 'alice'),
			{ returnDocument: 'after' },
		);
	});
});

describe('RoomsRaw atomic lastMessage reaction methods', () => {
	const setupModel = () => {
		const updateOne = jest.fn().mockResolvedValue({});
		const model = new RoomsRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'updateOne', { value: updateOne });
		return { model, updateOne };
	};

	it('addReactionInLastMessage should scope the atomic $addToSet to lastMessage._id and $ne username', async () => {
		const { model, updateOne } = setupModel();

		await model.addReactionInLastMessage('room-1', 'msg-1', ':thumbsup:', 'alice');

		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'room-1', 'lastMessage._id': 'msg-1', 'lastMessage.reactions.:thumbsup:.usernames': { $ne: 'alice' } },
			{ $addToSet: { 'lastMessage.reactions.:thumbsup:.usernames': 'alice' } },
		);
	});

	it('removeReactionInLastMessage should scope the atomic pipeline to lastMessage._id and username membership', async () => {
		const { model, updateOne } = setupModel();

		await model.removeReactionInLastMessage('room-1', 'msg-1', ':thumbsup:', 'alice');

		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'room-1', 'lastMessage._id': 'msg-1', 'lastMessage.reactions.:thumbsup:.usernames': 'alice' },
			buildRemoveReactionPipeline('lastMessage.reactions', ':thumbsup:', 'alice'),
		);
	});
});

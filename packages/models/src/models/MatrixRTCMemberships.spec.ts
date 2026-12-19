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

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { MatrixRTCMembershipsRaw } from './MatrixRTCMemberships';

const setupModel = () => {
	const findOne = jest.fn().mockResolvedValue(null);
	const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
	Object.defineProperty(model, 'findOne', { value: findOne });

	return { model, findOne };
};

describe('MatrixRTCMembershipsRaw.findOneRemoteByUserId', () => {
	it("should look among other servers' memberships of the user in the room, with the caller's options", async () => {
		const { model, findOne } = setupModel();

		await model.findOneRemoteByUserId('!room:remote', '@bob:remote', { sort: { joinedAt: -1 } });

		expect(findOne).toHaveBeenCalledWith({ mrid: '!room:remote', userId: '@bob:remote', local: false }, { sort: { joinedAt: -1 } });
	});
});

describe('MatrixRTCMembershipsRaw.findOneRemoteByEventIdAndUserId', () => {
	it('should look for the membership another server announced by that event, for that user', async () => {
		const { model, findOne } = setupModel();

		await model.findOneRemoteByEventIdAndUserId('!room:remote', '$join', '@bob:remote');

		expect(findOne).toHaveBeenCalledWith({ mrid: '!room:remote', eventId: '$join', userId: '@bob:remote', local: false }, undefined);
	});
});

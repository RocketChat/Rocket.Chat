import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsStub = sinon.stub();
const modelsMock = {
	Users: {
		findOneByEmailAddress: sinon.stub(),
		findOneByUsernameIgnoringCase: sinon.stub(),
		findOneById: sinon.stub(),
		insertMany: sinon.stub(),
	},
};
const addUserToDefaultChannels = sinon.stub();
const generateUsernameSuggestion = sinon.stub();
const insertUser = sinon.stub();
const callbacks = {
	run: sinon.stub(),
};
const hashPasswordMock = sinon.stub();
const generateTempPassword = sinon.stub();

let UserConverter: any;

describe('User Converter', () => {
	before(async () => {
		mock.module('../../../callbacks', { exports: { callbacks } });
		mock.module('../../../rooms/addUserToDefaultChannels', { exports: { addUserToDefaultChannels } });
		mock.module('../../../users/getUsernameSuggestion', { exports: { generateUsernameSuggestion } });
		mock.module('../../../users/saveUserIdentity', { exports: { saveUserIdentity: sinon.stub() } });
		mock.module('../../../users/setUserActiveStatus', { exports: { setUserActiveStatus: sinon.stub() } });
		mock.module('../../../notifyListener', { exports: { notifyOnUserChange: sinon.stub() } });
		mock.module('./generateTempPassword', { exports: { generateTempPassword } });
		mock.module('@rocket.chat/account-utils', { exports: { hashPassword: hashPasswordMock } });
		mock.module('../../../auth/insertUser', { exports: { insertUser } });
		({ UserConverter } = await import('./UserConverter'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Users', modelsMock.Users);
	});

	beforeEach(() => {
		modelsMock.Users.findOneByEmailAddress.reset();
		modelsMock.Users.findOneByUsernameIgnoringCase.reset();
		modelsMock.Users.findOneById.reset();
		modelsMock.Users.insertMany.reset();
		callbacks.run.reset();
		insertUser.reset();
		addUserToDefaultChannels.reset();
		generateUsernameSuggestion.reset();
		settingsStub.reset();
	});

	const userToImport = {
		name: 'user1',
		emails: ['user1@domain.com'],
		importIds: ['importId1'],
		username: 'username1',
	};

	describe('[findExistingUser]', () => {
		it('function should be called by the converter', async () => {
			const converter = new UserConverter({ workInMemory: true });
			const findExistingUser = sinon.stub(converter, 'findExistingUser');

			findExistingUser.throws();

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(findExistingUser.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal(['afterUserImport', { inserted: [], updated: [], skipped: 0, failed: 1 }]);
		});

		it('should search by email address', async () => {
			const converter = new UserConverter({ workInMemory: true });

			await converter.findExistingUser(userToImport);
			expect(modelsMock.Users.findOneByEmailAddress.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(modelsMock.Users.findOneByEmailAddress.getCall(0).args).to.be.an('array').that.contains('user1@domain.com');
		});

		it('should search by username', async () => {
			const converter = new UserConverter({ workInMemory: true });

			await converter.findExistingUser(userToImport);
			expect(modelsMock.Users.findOneByUsernameIgnoringCase.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(modelsMock.Users.findOneByUsernameIgnoringCase.getCall(0).args).to.be.an('array').that.contains('username1');
		});

		it('should not search by username if an user is found by email', async () => {
			const converter = new UserConverter({ workInMemory: true });

			modelsMock.Users.findOneByEmailAddress.resolves(userToImport);

			await converter.findExistingUser(userToImport);
			expect(modelsMock.Users.findOneByUsernameIgnoringCase.getCall(0)).to.be.null;
		});
	});

	describe('[buildNewUserObject]', () => {
		const mappedUser = (expectedData: Record<string, any>) => ({
			type: 'user',
			services: {
				password: {
					bcrypt: 'hashed=tempPassword',
				},
			},
			...expectedData,
		});

		let converter: any;

		before(() => {
			converter = new UserConverter({ workInMemory: true });
		});

		generateTempPassword.returns('tempPassword');
		hashPasswordMock.callsFake(async (pass: string) => `hashed=${pass}`);

		it('should map an empty object', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
				}),
			).to.be.deep.equal(mappedUser({}));
		});

		it('should map the name and username', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					name: 'name1',
					username: 'username1',
				}),
			).to.be.deep.equal(
				mappedUser({
					username: 'username1',
					name: 'name1',
				}),
			);
		});

		it('should map optional fields', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					statusText: 'statusText1',
					bio: 'bio1',
					avatarUrl: 'avatarUrl',
					utcOffset: 3,
				}),
			).to.be.deep.equal(
				mappedUser({
					statusText: 'statusText1',
					bio: 'bio1',
					_pendingAvatarUrl: 'avatarUrl',
					utcOffset: 3,
				}),
			);
		});

		it('should map custom fields', async () => {
			expect(
				await (converter as any).buildNewUserObject({
					emails: [],
					importIds: [],
					customFields: {
						age: 32,
						nickname: 'stitch',
					},
				}),
			).to.be.deep.equal(
				mappedUser({
					customFields: {
						age: 32,
						nickname: 'stitch',
					},
				}),
			);
		});

		it('should not map roles', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					roles: ['role1'],
				}),
			).to.be.deep.equal(mappedUser({}));
		});

		it('should map identifiers', async () => {
			expect(
				await converter.buildNewUserObject({
					name: 'user1',
					emails: ['user1@domain.com'],
					importIds: ['importId1'],
					username: 'username1',
				}),
			).to.be.deep.equal(
				mappedUser({
					username: 'username1',
					name: 'user1',
					importIds: ['importId1'],
					emails: [{ address: 'user1@domain.com', verified: false }],
				}),
			);
		});

		it('should map password', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					password: 'batata',
				}),
			).to.be.deep.equal(
				mappedUser({
					services: {
						password: {
							bcrypt: 'hashed=batata',
						},
					},
				}),
			);
		});

		it('should map ldap service data', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					services: {
						ldap: {
							id: 'id',
						},
					},
				}),
			).to.be.deep.equal(
				mappedUser({
					services: {
						ldap: {
							id: 'id',
						},
					},
					ldap: true,
				}),
			);
		});

		it('should map deleted users', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					deleted: true,
				}),
			).to.be.deep.equal(
				mappedUser({
					active: false,
				}),
			);
		});

		it('should map restored users', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					deleted: false,
				}),
			).to.be.deep.equal(
				mappedUser({
					active: true,
				}),
			);
		});

		it('should map user type', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					type: 'user',
				}),
			).to.be.deep.equal(mappedUser({}));
		});

		it('should map bot type', async () => {
			expect(
				await converter.buildNewUserObject({
					emails: [],
					importIds: [],
					type: 'bot',
				}),
			).to.be.deep.equal(
				mappedUser({
					type: 'bot',
					services: {
						password: {
							bcrypt: 'hashed=tempPassword',
						},
					},
				}),
			);
		});
	});

	describe('[insertUser]', () => {
		it('function should be called by the converter', async () => {
			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: true });

			modelsMock.Users.findOneByEmailAddress.resolves(null);
			modelsMock.Users.findOneByUsernameIgnoringCase.resolves(null);

			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.updateUser.getCalls()).to.be.an('array').with.lengthOf(0);
			expect(converter.insertUser.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(converter.insertUser.getCall(0).args).to.be.an('array').that.is.not.empty;
			expect(converter.insertUser.getCall(0).args[0]).to.be.deep.equal(userToImport);
			expect(addUserToDefaultChannels.getCalls()).to.be.an('array').with.lengthOf(0);
		});

		it('function should not be called when skipNewUsers = true', async () => {
			const converter = new UserConverter({ workInMemory: true, skipNewUsers: true });

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');
			sinon.stub(converter, 'skipMemoryRecord');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.insertUser.getCall(0)).to.be.null;
			expect(converter.skipMemoryRecord.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal(['afterUserImport', { inserted: [], updated: [], skipped: 1, failed: 0 }]);
		});

		it('function should not be called for existing users', async () => {
			const converter = new UserConverter({ workInMemory: true });

			sinon.stub(converter, 'findExistingUser');
			converter.findExistingUser.returns({ _id: 'oldId' });
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.insertUser.getCall(0)).to.be.null;
			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal([
				'afterUserImport',
				{ inserted: [], updated: ['oldId'], skipped: 0, failed: 0 },
			]);
		});

		it('addUserToDefaultChannels should be called by the converter on successful insert', async () => {
			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: false });

			modelsMock.Users.findOneByEmailAddress.resolves(null);
			modelsMock.Users.findOneByUsernameIgnoringCase.resolves(null);
			modelsMock.Users.findOneById.withArgs('newId').returns({ newUser: true });

			sinon.stub(converter, 'insertUser');

			converter.insertUser.callsFake(() => 'newId');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.insertUser.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(converter.insertUser.getCall(0).args).to.be.an('array').that.is.not.empty;
			expect(converter.insertUser.getCall(0).args[0]).to.be.deep.equal(userToImport);
			expect(addUserToDefaultChannels.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(addUserToDefaultChannels.getCall(0).args).to.be.an('array').that.deep.contains({ newUser: true });
		});

		it('should call insertUser with the mapped data and roles', async () => {
			const converter = new UserConverter({ workInMemory: true });
			let insertedUser = null;

			insertUser.callsFake((_options, data) => {
				insertedUser = {
					...data,
					_id: 'Id1',
				};
				return 'Id1';
			});

			modelsMock.Users.findOneById.withArgs('Id1').resolves(insertedUser);

			await (converter as any).insertUser({ ...userToImport, roles: ['role1', 'role2'] });

			expect(insertUser.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(insertUser.getCall(0).args).to.be.an('array').with.lengthOf(2);

			const usedParams = insertUser.getCall(0).args[1];
			expect(usedParams).to.deep.include({
				type: 'user',
				username: 'username1',
				name: 'user1',
				importIds: ['importId1'],
				emails: [{ address: 'user1@domain.com', verified: false }],
				globalRoles: ['role1', 'role2'],
			});
		});
	});

	describe('[updateUser]', () => {
		it('function should be called by the converter', async () => {
			const converter = new UserConverter({ workInMemory: true });

			sinon.stub(converter, 'findExistingUser');
			converter.findExistingUser.returns({ _id: 'oldId' });
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.insertUser.getCalls()).to.be.an('array').with.lengthOf(0);
			expect(converter.updateUser.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(converter.updateUser.getCall(0).args).to.be.an('array').that.is.not.empty;
			expect(converter.updateUser.getCall(0).args[1]).to.be.deep.equal(userToImport);
		});

		it('function should not be called when skipExistingUsers = true', async () => {
			const converter = new UserConverter({ workInMemory: true, skipExistingUsers: true });

			sinon.stub(converter, 'findExistingUser');
			converter.findExistingUser.returns({ _id: 'oldId' });
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');
			sinon.stub(converter, 'skipMemoryRecord');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.updateUser.getCall(0)).to.be.null;
			expect(converter.skipMemoryRecord.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal(['afterUserImport', { inserted: [], updated: [], skipped: 1, failed: 0 }]);
		});

		it('function should not be called for new users', async () => {
			const converter = new UserConverter({ workInMemory: true });

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData();

			expect(converter.updateUser.getCall(0)).to.be.null;
		});
	});

	const usersToImport = (count: number) =>
		Array.from({ length: count }, (_, index) => ({
			name: `user${index}`,
			emails: [`user${index}@domain.com`],
			importIds: [`importId${index}`],
			username: `username${index}`,
		}));

	const insertManyResult = (users: Array<{ _id: string }>) => ({
		insertedIds: Object.fromEntries(users.map(({ _id }, index) => [index, _id])),
	});

	describe('[batchConversion]', () => {
		beforeEach(() => {
			modelsMock.Users.insertMany.callsFake(async (users: Array<{ _id: string }>) => insertManyResult(users));
		});

		it('should insert a small import in a single batch', async () => {
			const converter = new UserConverter({ workInMemory: true, quickUserInsertion: true });

			for (const user of usersToImport(3)) {
				await converter.addObject(user);
			}
			await converter.convertData();

			expect(modelsMock.Users.insertMany.callCount).to.be.equal(1);
			expect(modelsMock.Users.insertMany.getCall(0).args[0]).to.have.lengthOf(3);
			expect(modelsMock.Users.insertMany.getCall(0).args[1]).to.be.deep.equal({ ordered: false });
		});

		it('should split a large import into batches of 50 users', async () => {
			const converter = new UserConverter({ workInMemory: true, quickUserInsertion: true });

			for (const user of usersToImport(120)) {
				await converter.addObject(user);
			}
			await converter.convertData();

			expect(modelsMock.Users.insertMany.getCalls().map((call) => call.args[0].length)).to.be.deep.equal([50, 50, 20]);
		});

		it('should report every inserted user to afterUserImport', async () => {
			const converter = new UserConverter({ workInMemory: true, quickUserInsertion: true });

			for (const user of usersToImport(2)) {
				await converter.addObject(user);
			}
			await converter.convertData();

			const insertedIds = modelsMock.Users.insertMany.getCall(0).args[0].map(({ _id }: { _id: string }) => _id);
			expect(callbacks.run.getCall(0).args).to.be.deep.equal([
				'afterUserImport',
				{ inserted: insertedIds, updated: [], skipped: 0, failed: 0 },
			]);
		});
	});

	describe('callbacks', () => {
		it('beforeImportFn should be triggered', async () => {
			const beforeImportFn = sinon.stub();

			beforeImportFn.callsFake(() => true);

			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: true });

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData({
				beforeImportFn,
			});

			expect(beforeImportFn.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(converter.insertUser.getCalls()).to.be.an('array').with.lengthOf(1);
		});

		it('afterImportFn should be triggered', async () => {
			const afterImportFn = sinon.stub();
			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: true });

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData({
				afterImportFn,
			});

			expect(converter.insertUser.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(afterImportFn.getCalls()).to.be.an('array').with.lengthOf(1);
		});

		it('should skip record if beforeImportFn returns false', async () => {
			let recordId = null;
			const beforeImportFn = sinon.stub();
			const afterImportFn = sinon.stub();

			beforeImportFn.callsFake((record) => {
				recordId = record._id;
				return false;
			});

			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: true });

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');
			sinon.stub(converter, 'skipMemoryRecord');

			await converter.addObject(userToImport);
			await converter.convertData({
				beforeImportFn,
				afterImportFn,
			});

			expect(beforeImportFn.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(converter.skipMemoryRecord.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(afterImportFn.getCalls()).to.be.an('array').with.lengthOf(0);
			expect(converter.skipMemoryRecord.getCall(0).args).to.be.an('array').that.is.deep.equal([recordId]);

			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal(['afterUserImport', { inserted: [], updated: [], skipped: 1, failed: 0 }]);
		});

		it('should not skip record if beforeImportFn returns true', async () => {
			let userId = null;
			const beforeImportFn = sinon.stub();
			const afterImportFn = sinon.stub();

			beforeImportFn.callsFake(() => true);

			afterImportFn.callsFake((record) => {
				userId = record.data._id;
			});

			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: true });

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');

			await converter.addObject(userToImport);
			await converter.convertData({
				beforeImportFn,
				afterImportFn,
			});

			expect(beforeImportFn.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(converter.insertUser.getCalls()).to.be.an('array').with.lengthOf(1);
			expect(afterImportFn.getCalls()).to.be.an('array').with.lengthOf(1);

			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal([
				'afterUserImport',
				{ inserted: [userId], updated: [], skipped: 0, failed: 0 },
			]);
		});

		it('onErrorFn should be triggered if there is no email and no username', async () => {
			const converter = new UserConverter({ workInMemory: true, skipDefaultChannels: true });

			const onErrorFn = sinon.stub();

			sinon.stub(converter, 'findExistingUser');
			sinon.stub(converter, 'insertUser');
			sinon.stub(converter, 'updateUser');
			sinon.stub(converter, 'saveError');

			await converter.addObject({
				name: 'user1',
				emails: [],
				importIds: [],
			});
			await converter.convertData({ onErrorFn });

			expect(converter.insertUser.getCall(0)).to.be.null;
			expect(callbacks.run.getCall(0)).to.not.be.null;
			expect(callbacks.run.getCall(0).args).to.be.deep.equal(['afterUserImport', { inserted: [], updated: [], skipped: 0, failed: 1 }]);
			expect(onErrorFn.getCall(0)).to.not.be.null;
			expect(converter.saveError.getCall(0)).to.not.be.null;
		});

		it('afterBatchFn should be triggered with the inserted count after each batch', async () => {
			const afterBatchFn = sinon.stub();
			const converter = new UserConverter({ workInMemory: true, quickUserInsertion: true });
			modelsMock.Users.insertMany.callsFake(async (users: Array<{ _id: string }>) => insertManyResult(users));

			for (const user of usersToImport(60)) {
				await converter.addObject(user);
			}
			await converter.convertData({ afterBatchFn });

			expect(afterBatchFn.getCalls().map((call) => call.args)).to.be.deep.equal([
				[50, 0],
				[10, 0],
			]);
		});

		it('afterBatchFn should report the failed users when only part of a batch is inserted', async () => {
			const afterBatchFn = sinon.stub();
			const converter = new UserConverter({ workInMemory: true, quickUserInsertion: true });
			modelsMock.Users.insertMany.rejects(
				Object.assign(new Error('duplicate key'), { result: { result: { insertedIds: ['id1'], nInserted: 1 } } }),
			);

			for (const user of usersToImport(3)) {
				await converter.addObject(user);
			}
			await converter.convertData({ afterBatchFn });

			expect(afterBatchFn.calledOnceWithExactly(1, 2)).to.be.true;
		});
	});
});

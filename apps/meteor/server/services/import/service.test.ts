import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IImport, IImportUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const sandbox = sinon.createSandbox();
let ImportService: typeof import('./service').ImportService;

const mockImportsInvalidateAllOperations = sandbox.stub();
const mockImportsInsertOne = sandbox.stub<unknown[], Promise<{ insertedId: string }>>();
const mockImportsFindOneById = sandbox.stub<[string], Promise<IImport | null>>();
const mockImportsFindLastImport = sandbox.stub<[], Promise<IImport | null>>();
const mockImportsIncreaseTotalCount = sandbox.stub();
const mockImportsSetOperationStatus = sandbox.stub();
const mockImportDataDeleteMany = sandbox.stub();
const mockImportDataInsertMany = sandbox.stub<[{ data: { roles: string[] } }[]], Promise<unknown>>();

const mockImportersGet = sandbox.stub();

const mockSettingsGet = sandbox.stub();

const mockValidateRoleList = sandbox.stub<unknown[], Promise<boolean>>();

const mockGetNewUserRoles = sandbox.stub();

const createMockOperation = (overrides?: Partial<IImport>): IImport => ({
	_id: new ObjectId().toHexString(),
	type: 'csv',
	importerKey: 'csv',
	ts: new Date(),
	status: 'importer_new',
	valid: true,
	user: 'user123',
	_updatedAt: new Date(),
	...overrides,
});

describe('ImportService', () => {
	before(() => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				ServiceClassInternal: class {
					protected name = '';
				},
			},
		});
		mock.module('../../lib/import', {
			exports: {
				Importers: {
					get: mockImportersGet,
				},
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: {
					get: mockSettingsGet,
				},
			},
		});
		mock.module('../../lib/roles/validateRoleList', {
			exports: {
				validateRoleList: mockValidateRoleList,
			},
		});
		mock.module('../user/lib/getNewUserRoles', {
			exports: {
				getNewUserRoles: mockGetNewUserRoles,
			},
		});
		mockModel('Imports', {
			invalidateAllOperations: mockImportsInvalidateAllOperations,
			insertOne: mockImportsInsertOne,
			findOneById: mockImportsFindOneById,
			findLastImport: mockImportsFindLastImport,
			increaseTotalCount: mockImportsIncreaseTotalCount,
			setOperationStatus: mockImportsSetOperationStatus,
		});
		mockModel('ImportData', {
			deleteMany: mockImportDataDeleteMany,
			insertMany: mockImportDataInsertMany,
		});
		({ ImportService } = requireFresh<typeof import('./service')>(require, './service'));
	});
	after(() => mock.restoreAll());

	let service: InstanceType<typeof ImportService>;

	beforeEach(() => {
		sandbox.resetHistory();
		service = new ImportService();
		mockGetNewUserRoles.returns(['user']);
		mockValidateRoleList.resolves(true);
	});

	describe('clear', () => {
		it('should invalidate all operations and delete import data', async () => {
			await service.clear();

			expect(mockImportsInvalidateAllOperations.callCount).to.equal(1);
			sinon.assert.calledWithExactly(mockImportDataDeleteMany, {});
		});
	});

	describe('newOperation', () => {
		it('should clear previous operations and create a new import', async () => {
			const mockOperation = createMockOperation();

			mockImportsInsertOne.resolves({ insertedId: mockOperation._id });
			mockImportsFindOneById.resolves(mockOperation);

			const result = await service.newOperation('user123', 'csv', 'csv');

			expect(mockImportsInvalidateAllOperations.called).to.be.true;
			sinon.assert.calledWithExactly(mockImportDataDeleteMany, {});
			const [inserted] = mockImportsInsertOne.firstCall.args as [{ ts: Date }];
			expect(inserted.ts).to.be.instanceOf(Date);
			expect(inserted).to.deep.equal({
				type: 'csv',
				importerKey: 'csv',
				ts: inserted.ts,
				status: 'importer_new',
				valid: true,
				user: 'user123',
			});
			expect(result).to.deep.equal(mockOperation);
		});

		it('should throw an error if operation creation fails', async () => {
			mockImportsInsertOne.resolves({ insertedId: new ObjectId().toHexString() });
			mockImportsFindOneById.resolves(null);

			await expect(service.newOperation('user123', 'csv', 'csv')).to.be.rejectedWith('failed to create import operation');
		});
	});

	describe('status', () => {
		it('should return state "none" when no operation exists', async () => {
			mockImportsFindLastImport.resolves(null);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'none' });
		});

		it('should return "new" state for importer_new status', async () => {
			const mockOperation = createMockOperation();
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'new', operation: mockOperation });
		});

		it('should return "loading" state for uploading status', async () => {
			const mockOperation = createMockOperation({ status: 'importer_uploading' });
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'loading', operation: mockOperation });
		});

		it('should return "ready" state for user_selection status', async () => {
			const mockOperation = createMockOperation({ status: 'importer_user_selection' });
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'ready', operation: mockOperation });
		});

		it('should return "importing" state for importing statuses', async () => {
			const mockOperation = createMockOperation({ status: 'importer_importing_users' });
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'importing', operation: mockOperation });
		});

		it('should return "done" state for importer_done status', async () => {
			const mockOperation = createMockOperation({ status: 'importer_done' });
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'done', operation: mockOperation });
		});

		it('should return "error" state for invalid operation', async () => {
			const mockOperation = createMockOperation({ valid: false });
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'error', operation: mockOperation });
		});

		it('should return "canceled" state for cancelled import', async () => {
			const mockOperation = createMockOperation({ status: 'importer_import_cancelled' });
			mockImportsFindLastImport.resolves(mockOperation);

			const result = await service.status();

			expect(result).to.deep.equal({ state: 'canceled', operation: mockOperation });
		});
	});

	describe('addUsers', () => {
		const mockOperation = createMockOperation({
			_id: 'op1',
		});

		beforeEach(() => {
			mockImportsFindLastImport.resolves(mockOperation);
		});

		it('should return early for empty users array', async () => {
			await service.addUsers([]);

			expect(mockImportsFindLastImport.called).to.be.false;
			expect(mockImportDataInsertMany.called).to.be.false;
		});

		it('should throw error if operation is not valid', async () => {
			mockImportsFindLastImport.resolves({ ...mockOperation, valid: false });

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user' },
			];

			await expect(service.addUsers(users)).to.be.rejectedWith('Import operation not initialized.');
		});

		it('should throw error if user has no emails', async () => {
			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [{ emails: [], importIds: ['id1'], type: 'user' }];

			await expect(service.addUsers(users)).to.be.rejectedWith('Users are missing required data.');
		});

		it('should throw error if user has no importIds', async () => {
			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: [], type: 'user' },
			];

			await expect(service.addUsers(users)).to.be.rejectedWith('Users are missing required data.');
		});

		it('should throw error if roles are invalid', async () => {
			mockValidateRoleList.resolves(false);

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user', roles: ['invalid-role'] },
			];

			await expect(service.addUsers(users)).to.be.rejectedWith('One or more of the users have been assigned invalid roles.');
		});

		it('should add users with default roles when no roles provided', async () => {
			mockGetNewUserRoles.returns(['user']);

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user' },
			];

			await service.addUsers(users);

			sinon.assert.calledWithExactly(mockImportDataInsertMany, [sinon.match({ data: sinon.match({ roles: ['user'] }), dataType: 'user' })]);
		});

		// Test for the condition fixed in the previous commit:
		// The fix was changing `[...new Set(...data.roles, ...defaultRoles)]` to `[...new Set([...data.roles, ...defaultRoles])]`
		// This ensures user roles are properly merged with default roles without duplicates
		it('should correctly merge user roles with default roles without duplicates', async () => {
			mockGetNewUserRoles.returns(['user', 'guest']);

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user', roles: ['admin', 'user'] }, // 'user' is in both
			];

			await service.addUsers(users);

			const insertCall = mockImportDataInsertMany.firstCall.args[0];
			const insertedRoles = insertCall[0].data.roles;

			// Verify roles are merged correctly: admin, user, guest (user appears once due to Set deduplication)
			expect(insertedRoles).to.include('admin');
			expect(insertedRoles).to.include('user');
			expect(insertedRoles).to.include('guest');
			// Ensure no duplicates - the length should be exactly 3
			expect(insertedRoles.length).to.equal(3);
			expect(new Set(insertedRoles).size).to.equal(3);
		});

		it('should correctly merge multiple user roles with multiple default roles', async () => {
			mockGetNewUserRoles.returns(['user', 'default-role']);

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{
					emails: ['test1@example.com'],
					importIds: ['id1'],
					type: 'user',
					roles: ['admin', 'moderator'],
				},
				{
					emails: ['test2@example.com'],
					importIds: ['id2'],
					type: 'user',
					roles: ['user'], // Already in default roles
				},
			];

			await service.addUsers(users);

			const insertCall = mockImportDataInsertMany.firstCall.args[0];

			// First user: admin, moderator + user, default-role = 4 unique roles
			const firstUserRoles = insertCall[0].data.roles;
			expect(firstUserRoles).to.include('admin');
			expect(firstUserRoles).to.include('moderator');
			expect(firstUserRoles).to.include('user');
			expect(firstUserRoles).to.include('default-role');
			expect(new Set(firstUserRoles).size).to.equal(4);

			// Second user: user + user, default-role = should dedupe to 2 unique roles
			const secondUserRoles = insertCall[1].data.roles;
			expect(secondUserRoles).to.include('user');
			expect(secondUserRoles).to.include('default-role');
			expect(new Set(secondUserRoles).size).to.equal(2);
		});

		it('should update operation status and count after adding users', async () => {
			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user' },
			];

			await service.addUsers(users);

			sinon.assert.calledWithExactly(mockImportsIncreaseTotalCount, 'op1', 'users', 1);
			sinon.assert.calledWithExactly(mockImportsSetOperationStatus, 'op1', 'importer_user_selection');
		});

		it('should throw error when operation is in loading state', async () => {
			mockImportsFindLastImport.resolves({ ...mockOperation, status: 'importer_uploading' });

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user' },
			];

			await expect(service.addUsers(users)).to.be.rejectedWith('The current import operation can not receive new data.');
		});

		it('should throw error when operation is in importing state', async () => {
			mockImportsFindLastImport.resolves({ ...mockOperation, status: 'importer_importing_users' });

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user' },
			];

			await expect(service.addUsers(users)).to.be.rejectedWith('The current import operation can not receive new data.');
		});

		it('should throw error when operation is done', async () => {
			mockImportsFindLastImport.resolves({ ...mockOperation, status: 'importer_done' });

			const users: Omit<IImportUser, '_id' | 'services' | 'customFields'>[] = [
				{ emails: ['test@example.com'], importIds: ['id1'], type: 'user' },
			];

			await expect(service.addUsers(users)).to.be.rejectedWith('The current import operation is already finished.');
		});
	});

	describe('run', () => {
		const mockOperation = createMockOperation({ status: 'importer_user_selection' });

		it('should throw error if operation not found', async () => {
			mockImportsFindLastImport.resolves(null);

			await expect(service.run('user123')).to.be.rejectedWith('error-operation-not-found');
		});

		it('should throw error if operation is invalid', async () => {
			mockImportsFindLastImport.resolves({ ...mockOperation, valid: false });

			await expect(service.run('user123')).to.be.rejectedWith('error-operation-not-found');
		});

		it('should throw error if operation status is not user_selection', async () => {
			mockImportsFindLastImport.resolves({ ...mockOperation, status: 'importer_new' });

			await expect(service.run('user123')).to.be.rejectedWith('error-invalid-operation-status');
		});

		it('should throw error if importer not found', async () => {
			mockImportsFindLastImport.resolves(mockOperation);
			mockImportersGet.returns(null);

			await expect(service.run('user123')).to.be.rejectedWith('error-importer-not-defined');
		});

		it('should start import with correct options', async () => {
			mockImportsFindLastImport.resolves(mockOperation);
			mockSettingsGet.returns(true);

			const mockStartImport = sandbox.stub<unknown[], Promise<unknown>>();
			const MockImporter = sandbox.stub().callsFake(() => ({
				startImport: mockStartImport,
			}));

			mockImportersGet.returns({
				importer: MockImporter,
			});

			await service.run('user123');

			sinon.assert.calledWithExactly(mockImportersGet, 'csv');
			sinon.assert.calledWithExactly(MockImporter, { importer: MockImporter }, mockOperation, {
				skipUserCallbacks: true,
				skipDefaultChannels: true,
				enableEmail2fa: true,
				quickUserInsertion: true,
				skipExistingUsers: true,
			});
			sinon.assert.calledWithExactly(mockStartImport, { users: { all: true } }, 'user123');
		});
	});
});

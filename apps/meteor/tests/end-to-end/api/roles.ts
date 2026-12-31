import { after, before, describe, it } from 'node:test';

import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import type { Response } from 'supertest';

import { getCredentials, api, request, credentials } from '../../data/api-data';
import { updatePermission } from '../../data/permissions.helper';
import { createRoom, deleteRoom } from '../../data/rooms.helper';
import { password, adminUsername } from '../../data/user';
import { createUser, deleteUser, login } from '../../data/users.helper';

describe('[Roles]', () => {
	const isEnterprise = Boolean(process.env.IS_EE);

	before((_t, done) => getCredentials(done));

	describe('[/roles.create]', () => {
		const testRoleName = `role.test.${Date.now()}`;
		let createdRoleId: string | undefined;

		after(async () => {
			if (createdRoleId) {
				await request.post(api('roles.delete')).set(credentials).send({ roleId: createdRoleId });
			}
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should throw an error when not running EE to create a role', { skip: isEnterprise }, async () => {
			await request
				.post(api('roles.create'))
				.set(credentials)
				.send({
					name: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error', 'This is an enterprise feature [error-action-not-allowed]');
					expect(res.body).to.have.property('errorType', 'error-action-not-allowed');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should successfully create a role in EE', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.create'))
				.set(credentials)
				.send({
					name: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('role');
					expect(res.body.role).to.have.property('name', testRoleName);
					createdRoleId = res.body.role._id;
				});
		});
	});

	describe('[/roles.update]', () => {
		const testRoleName = `role.test.${Date.now()}`;
		const newTestRoleName = `role.test.updated.${Date.now()}`;
		let testRoleId = '';

		before(async () => {
			if (!isEnterprise) {
				return;
			}

			await request
				.post(api('roles.create'))
				.set(credentials)
				.send({
					name: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('role');
					expect(res.body.role).to.have.property('name', testRoleName);
					testRoleId = res.body.role._id;
				});
		});

		after(async () => {
			if (!isEnterprise) {
				return;
			}
			await request.post(api('roles.delete')).set(credentials).send({
				roleId: testRoleId,
			});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should throw an error when not running EE to update a role', { skip: isEnterprise }, async () => {
			await request
				.post(api('roles.update'))
				.set(credentials)
				.send({
					name: testRoleName,
					roleId: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error', 'This is an enterprise feature [error-action-not-allowed]');
					expect(res.body).to.have.property('errorType', 'error-action-not-allowed');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should successfully update a role in EE', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.update'))
				.set(credentials)
				.send({
					name: newTestRoleName,
					roleId: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('role');
					expect(res.body.role).to.have.property('name', newTestRoleName);
				});
		});
	});

	describe('[/roles.getUsersInRole]', () => {
		let testUser: IUser;
		let testUserCredentials: { 'X-Auth-Token': string; 'X-User-Id': string };
		const testRoleName = `role.getUsersInRole.${Date.now()}`;
		let testRoleId = '';

		before(async () => {
			await updatePermission('access-permissions', ['admin']);
			testUser = await createUser();
			testUserCredentials = await login(testUser.username, password);

			if (!isEnterprise) {
				return;
			}

			await request
				.post(api('roles.create'))
				.set(credentials)
				.send({
					name: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('role');
					expect(res.body.role).to.have.property('name', testRoleName);
					testRoleId = res.body.role._id;
				});
		});

		after(async () => {
			await deleteUser(testUser);
			if (!isEnterprise) {
				return;
			}

			await request.post(api('roles.delete')).set(credentials).send({
				roleId: testRoleId,
			});
		});

		it('should successfully get an empty list of users in a role if no user has been assigned to it', { skip: !isEnterprise }, async () => {
			await request
				.get(api('roles.getUsersInRole'))
				.set(credentials)
				.query({
					role: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('total', 0);
					expect(res.body).to.have.property('users').that.is.an('array').that.is.empty;
				});
		});

		it('should successfully get a list of users in a role', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.addUserToRole'))
				.set(credentials)
				.send({
					roleId: testRoleId,
					username: adminUsername,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res) => {
					expect(res.body).to.have.property('success', true);
				});

			await request
				.get(api('roles.getUsersInRole'))
				.set(credentials)
				.query({
					role: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('total', 1);
					expect(res.body).to.have.property('users').that.is.an('array').of.length(1);
					expect(res.body.users[0]).to.have.property('_id', credentials['X-User-Id']);
				});
		});

		it('should fail getting a list of users in a role in case an invalid role is provided', { skip: !isEnterprise }, async () => {
			await request
				.get(api('roles.getUsersInRole'))
				.set(credentials)
				.query({
					role: 'invalid-role',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-invalid-roleId');
				});
		});

		it('should fail when user does NOT have the access-permissions permission', async () => {
			await request
				.get(api('roles.getUsersInRole'))
				.set(testUserCredentials)
				.query({
					role: 'admin',
				})
				.expect('Content-Type', 'application/json')
				.expect(403)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-forbidden');
				});
		});

		(isEnterprise ? it : it.skip)('should fail getting a list of users in a role in case a role name is provided', async () => {
			await request
				.get(api('roles.getUsersInRole'))
				.set(credentials)
				.query({
					role: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-invalid-roleId');
				});
		});
	});

	describe('[/roles.delete]', () => {
		let testUser: IUser;
		let testUserCredentials: { 'X-Auth-Token': string; 'X-User-Id': string };
		const testRoleName = `role.delete.${Date.now()}`;
		let testRoleId = '';

		before(async () => {
			if (!isEnterprise) {
				return;
			}

			testUser = await createUser();
			testUserCredentials = await login(testUser.username, password);
			await updatePermission('access-permissions', ['admin']);
			await request
				.post(api('roles.create'))
				.set(credentials)
				.send({
					name: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('role');
					expect(res.body.role).to.have.property('name', testRoleName);
					testRoleId = res.body.role._id;
				});
		});

		after(async () => {
			if (!isEnterprise) {
				return;
			}
			await deleteUser(testUser);
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should fail deleting a role when user does NOT have the access-permissions permission', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.delete'))
				.set(testUserCredentials)
				.send({
					roleId: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(403)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-forbidden');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should fail deleting a role in EE in case an invalid role is provided', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.delete'))
				.set(credentials)
				.send({
					roleId: 'invalid-role',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-invalid-roleId');
					expect(res.body).to.have.property('error', 'This role does not exist [error-invalid-roleId]');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should successfully delete a role in EE', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.delete'))
				.set(credentials)
				.send({
					roleId: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});
	});

	describe('[/roles.removeUserFromRole]', () => {
		let testUser: IUser;
		let testUserCredentials: { 'X-Auth-Token': string; 'X-User-Id': string };
		const testRoleName = `role.removeUsersFromRole.${Date.now()}`;
		let testRoleId = '';

		before(async () => {
			await updatePermission('access-permissions', ['admin']);
			testUser = await createUser();
			testUserCredentials = await login(testUser.username, password);
			if (!isEnterprise) {
				return;
			}

			await request
				.post(api('roles.create'))
				.set(credentials)
				.send({
					name: testRoleName,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('role');
					expect(res.body.role).to.have.property('name', testRoleName);
					testRoleId = res.body.role._id;
				});
			await request
				.post(api('roles.addUserToRole'))
				.set(credentials)
				.send({
					roleId: testRoleId,
					username: testUser.username,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		after(async () => {
			await request.post(api('roles.delete')).set(credentials).send({
				roleId: testRoleId,
			});
			await deleteUser(testUser);
		});

		it('should fail removing a user from a role when user does NOT have the access-permissions permission', async () => {
			await request
				.post(api('roles.removeUserFromRole'))
				.set(testUserCredentials)
				.send({
					roleId: testRoleId,
					username: testUser.username,
				})
				.expect('Content-Type', 'application/json')
				.expect(403)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-forbidden');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should fail removing an invalid user from a role', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.removeUserFromRole'))
				.set(credentials)
				.send({
					roleId: testRoleId,
					username: 'invalid-username',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-invalid-user');
					expect(res.body).to.have.property('error', 'There is no user with this username [error-invalid-user]');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should fail removing a user from an invalid role', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.removeUserFromRole'))
				.set(credentials)
				.send({
					roleId: 'invalid-role',
					username: testUser.username,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-invalid-roleId');
					expect(res.body).to.have.property('error', 'This role does not exist [error-invalid-roleId]');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should fail removing a user from a role they do not have', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.removeUserFromRole'))
				.set(credentials)
				.send({
					roleId: 'admin',
					username: testUser.username,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('errorType', 'error-user-not-in-role');
					expect(res.body).to.have.property('error', 'User is not in this role [error-user-not-in-role]');
				});
		});

		// TODO this is not the right way to do it. We're doing this way for now just because we have separate CI jobs for EE and CE,
		// ideally we should have a single CI job that adds a license and runs both CE and EE tests.
		it('should successfully remove a user from a role', { skip: !isEnterprise }, async () => {
			await request
				.post(api('roles.removeUserFromRole'))
				.set(credentials)
				.send({
					roleId: testRoleId,
					username: testUser.username,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
			await request
				.get(api('roles.getUsersInRole'))
				.set(credentials)
				.query({
					role: testRoleId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('total', 0);
					expect(res.body).to.have.property('users');
					expect(res.body.users).to.be.an('array').that.is.empty;
				});
		});
	});

	describe('[/roles.removeUserFromRole] subscription-scoped roles', () => {
		let testUser: IUser;
		let testRoomId: IRoom['_id'];

		before(async () => {
			await updatePermission('access-permissions', ['admin']);
			testUser = await createUser();
			const room = await createRoom({
				type: 'c',
				name: `role.removeUserFromRole.scoped.${Date.now()}`,
				members: [testUser.username as string],
			});
			testRoomId = room.body.channel._id;
		});

		after(async () => {
			await deleteRoom({ type: 'c', roomId: testRoomId });
			await deleteUser(testUser);
		});

		it('should remove a user from a room-scoped role when the room is given as roomId', async () => {
			await request
				.post(api('roles.addUserToRole'))
				.set(credentials)
				.send({
					roleId: 'moderator',
					username: testUser.username,
					roomId: testRoomId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});

			await request
				.post(api('roles.removeUserFromRole'))
				.set(credentials)
				.send({
					roleId: 'moderator',
					username: testUser.username,
					roomId: testRoomId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});

			await request
				.get(api('roles.getUsersInRole'))
				.set(credentials)
				.query({
					role: 'moderator',
					roomId: testRoomId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('total', 0);
				});
		});
	});

	describe('[/roles.getUsersInPublicRoles]', () => {
		it('should return public roles', async () => {
			await request
				.get(api('roles.getUsersInPublicRoles'))
				.set(credentials)
				.expect(200)
				.expect((res) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('users');
					expect(res.body.users).to.be.an('array');
					// payload schema is checked in the endpoint
					expect(res.body.users.length).to.be.greaterThan(0);
				});
		});
	});

	describe('[/roles.list]', () => {
		let user: IUser;
		let userCredentials: { 'X-Auth-Token': string; 'X-User-Id': string };

		before(async () => {
			user = await createUser();
			userCredentials = await login(user.username, password);
		});

		after(() => deleteUser(user));

		it('should return the built-in roles to any logged-in user', async () => {
			const res = await request.get(api('roles.list')).set(userCredentials).expect(200);

			expect(res.body.roles.map(({ _id }: { _id: string }) => _id)).to.include.members(['admin', 'user', 'owner']);
		});
	});

	describe('[/roles.sync]', () => {
		it('should return every role when no date is given', async () => {
			const res = await request.get(api('roles.sync')).set(credentials).expect(200);
			const list = await request.get(api('roles.list')).set(credentials).expect(200);

			expect(res.body.roles.update.map(({ _id }: { _id: string }) => _id)).to.have.members(
				list.body.roles.map(({ _id }: { _id: string }) => _id),
			);
		});

		it('should return only the roles changed after updatedSince', async () => {
			const res = await request
				.get(api('roles.sync'))
				.set(credentials)
				.query({ updatedSince: new Date(Date.now() + 60_000).toISOString() })
				.expect(200);

			expect(res.body.roles).to.deep.equal({ update: [], remove: [] });
		});

		it('should fail if updatedSince is not a date', async () => {
			const res = await request.get(api('roles.sync')).set(credentials).query({ updatedSince: 'not-a-date' }).expect(400);

			expect(res.body).to.have.property('errorType', 'error-invalid-param');
		});
	});
});

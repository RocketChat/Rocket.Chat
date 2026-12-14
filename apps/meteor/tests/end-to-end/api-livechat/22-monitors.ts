/* oxlint-disable @typescript-eslint/no-non-null-assertion */
import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { ILivechatDepartment, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { getCredentials, api, request, credentials } from '../../data/api-data';
import { addOrRemoveAgentFromDepartment, createDepartment } from '../../data/livechat/department';
import {
	createAgent,
	createLivechatRoom,
	createManager,
	createVisitor,
	getLivechatRoomInfo,
	makeAgentAvailable,
} from '../../data/livechat/rooms';
import { createMonitor, createUnit } from '../../data/livechat/units';
import { updateSetting, updatePermission, restorePermissionToRoles, removePermissionFromAllRoles } from '../../data/permissions.helper';
import { password } from '../../data/user';
import { createUser, deleteUser, login, setUserActiveStatus } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

type TestUser = { user: IUser; credentials: Credentials };

(IS_EE ? describe : describe.skip)('Omnichannel - Monitors', () => {
	let manager: TestUser;
	let monitor: TestUser;
	let noUnitDepartment: ILivechatDepartment;
	let unitDepartment: ILivechatDepartment;

	before((_t, done) => getCredentials(done));
	before(async () => {
		await updateSetting('Livechat_enabled', true);
		await updateSetting('Livechat_accept_chats_with_no_agents', true);
		await setUserActiveStatus('rocketchat.internal.admin.test', true);
		await createAgent();
		await makeAgentAvailable();
	});
	before(async () => {
		const user = await createUser();
		const userCredentials = await login(user.username, password);
		if (!user.username) {
			throw new Error('user not created');
		}
		await createManager(user.username);

		manager = {
			user,
			credentials: userCredentials,
		};
	});
	before(async () => {
		const user = await createUser();
		const userCredentials = await login(user.username, password);
		if (!user.username) {
			throw new Error('user not created');
		}
		await createMonitor(user.username);

		monitor = {
			user,
			credentials: userCredentials,
		};
	});
	before(async () => {
		noUnitDepartment = await createDepartment();
		unitDepartment = await createDepartment();

		await createUnit(monitor.user._id, monitor.user.username!, [unitDepartment._id]);
	});
	before(async () => {
		await updatePermission('transfer-livechat-guest', ['admin', 'livechat-manager', 'livechat-agent', 'livechat-monitor']);
	});

	describe('Monitors', () => {
		let user: IUser;
		before(async () => {
			user = await createUser();
		});
		after(async () => {
			await deleteUser(user);
		});

		it('should properly create a new monitor', async () => {
			const { body } = await request.post(api('livechat/monitors.create')).send({ username: user.username }).set(credentials).expect(200);

			expect(body.success).to.be.true;
		});

		it('should not fail when trying to create a monitor that already exists', async () => {
			const { body } = await request.post(api('livechat/monitors.create')).send({ username: user.username }).set(credentials).expect(200);

			expect(body.success).to.be.true;
		});

		it('should fail when trying to create a monitor with an invalid username', async () => {
			const { body } = await request
				.post(api('livechat/monitors.create'))
				.set(credentials)
				.send({ username: 'invalid-username' })
				.expect(400);

			expect(body.success).to.be.false;
			expect(body).to.have.property('error').to.be.equal('Invalid user [error-invalid-user]');
		});

		it('should fail when trying to create a monitor with an empty username', async () => {
			const { body } = await request.post(api('livechat/monitors.create')).set(credentials).send({ username: '' }).expect(400);

			expect(body.success).to.be.false;
			expect(body).to.have.property('error').to.be.equal('Invalid user [error-invalid-user]');
		});

		it('should remove a monitor', async () => {
			const { body } = await request.post(api('livechat/monitors.delete')).set(credentials).send({ username: user.username }).expect(200);

			expect(body.success).to.be.true;
		});

		it('should fail when trying to remove a monitor that does not exist', async () => {
			const { body } = await request
				.post(api('livechat/monitors.delete'))
				.set(credentials)
				.send({ username: 'some-random-username' })
				.expect(400);

			expect(body.success).to.be.false;
			expect(body).to.have.property('error').to.be.equal('Invalid user');
		});
	});

	describe('[GET] livechat/monitors', () => {
		it('should fail if manage-livechat-monitors permission is missing', async () => {
			await removePermissionFromAllRoles('manage-livechat-monitors');
			await request.get(api('livechat/monitors')).set(credentials).expect(403);
		});
		it('should return all monitors', async () => {
			await restorePermissionToRoles('manage-livechat-monitors');
			const user = await createUser();
			await createMonitor(user.username);

			const { body } = await request.get(api('livechat/monitors')).set(credentials).query({ text: user.username }).expect(200);
			expect(body).to.have.property('monitors');
			expect(body.monitors).to.have.lengthOf(1);
			expect(body.monitors[0]).to.have.property('username', user.username);

			// cleanup
			await deleteUser(user);
		});
	});

	describe('livechat/monitors/:username', () => {
		it('should fail if manage-livechat-monitors permission is missing', async () => {
			await removePermissionFromAllRoles('manage-livechat-monitors');
			await request.get(api('livechat/monitors/123')).set(credentials).expect(403);
		});
		it('should return a monitor', async () => {
			await restorePermissionToRoles('manage-livechat-monitors');
			const user = await createUser();
			await createMonitor(user.username);

			const { body } = await request
				.get(api(`livechat/monitors/${user.username}`))
				.set(credentials)
				.expect(200);
			expect(body).to.have.property('username', user.username);

			// cleanup
			await deleteUser(user);
		});
	});

	describe('Monitors & Rooms', () => {
		it('should not return a room of a department that the monitor is not assigned to', async () => {
			const visitor = await createVisitor(noUnitDepartment._id);
			const room = await createLivechatRoom(visitor.token);

			const { body } = await request
				.get(api('livechat/rooms'))
				.set(monitor.credentials)
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('rooms').that.is.an('array');
			expect(body.rooms.find((r: any) => r._id === room._id)).to.not.exist;
		});
		it('should return a room of a department the monitor is assigned to', async () => {
			const visitor = await createVisitor(unitDepartment._id);
			const room = await createLivechatRoom(visitor.token);

			const { body } = await request
				.get(api('livechat/rooms'))
				.set(monitor.credentials)
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('rooms').that.is.an('array');
			expect(body.rooms.find((r: any) => r._id === room._id)).to.exist;
		});
	});

	describe('Monitors & Departments', () => {
		it('should not return a department that the monitor is not assigned to', async () => {
			const { body } = await request
				.get(api('livechat/department'))
				.query({ onlyMyDepartments: true })
				.set(monitor.credentials)
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('departments').that.is.an('array');
			expect(body.departments.find((d: any) => d._id === noUnitDepartment._id)).to.not.exist;
		});
		it('should return a department that the monitor is assigned to', async () => {
			const { body } = await request
				.get(api('livechat/department'))
				.query({ onlyMyDepartments: true })
				.set(monitor.credentials)
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('departments').that.is.an('array');
			expect(body.departments.length).to.be.equal(1);
			expect(body.departments.find((d: any) => d._id === unitDepartment._id)).to.exist;
		});
		it('should return both created departments to a manager', async () => {
			const { body } = await request
				.get(api('livechat/department'))
				.query({ onlyMyDepartments: true, sort: '{ "_updatedAt": 1 }' })
				.set(manager.credentials)
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('departments').that.is.an('array');
			expect(body.departments.find((d: any) => d._id === noUnitDepartment._id)).to.exist;
			expect(body.departments.find((d: any) => d._id === unitDepartment._id)).to.exist;
		});
		it('should also return a department where the monitor serves as an agent', async (t) => {
			const monitorAsAgent = { agentId: monitor.user._id, username: monitor.user.username!, count: 0, order: 0 };
			await createAgent(monitor.user.username!);
			await addOrRemoveAgentFromDepartment(noUnitDepartment._id, monitorAsAgent, true);
			t.after(() => addOrRemoveAgentFromDepartment(noUnitDepartment._id, monitorAsAgent, false));

			const { body } = await request
				.get(api('livechat/department'))
				.query({ onlyMyDepartments: true })
				.set(monitor.credentials)
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('departments').that.is.an('array');
			expect(body.departments.map((d: any) => d._id)).to.have.members([unitDepartment._id, noUnitDepartment._id]);
		});
	});

	describe('Monitors & Forward', () => {
		it('should successfully forward a room to another agent', async () => {
			const visitor = await createVisitor(unitDepartment._id);
			const room = await createLivechatRoom(visitor.token);

			const { body } = await request
				.post(api('livechat/room.forward'))
				.set(monitor.credentials)
				.send({
					roomId: room._id,
					userId: 'rocketchat.internal.admin.test',
				})
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('success', true);

			const room2 = await getLivechatRoomInfo(room._id);

			expect(room2).to.have.property('servedBy').that.is.an('object');
			expect(room2.servedBy).to.have.property('_id', 'rocketchat.internal.admin.test');
		});
		it('should successfully forward a room to a department', async () => {
			const visitor = await createVisitor(noUnitDepartment._id);
			const room = await createLivechatRoom(visitor.token);

			const { body } = await request
				.post(api('livechat/room.forward'))
				.set(monitor.credentials)
				.send({
					roomId: room._id,
					departmentId: unitDepartment._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200);

			expect(body).to.have.property('success', true);

			const room2 = await getLivechatRoomInfo(room._id);
			expect(room2.departmentId).to.be.equal(unitDepartment._id);
		});
	});
});

(IS_EE ? describe : describe.skip)('Omnichannel - Monitors without manage-livechat-monitors', () => {
	let user: IUser;
	let userCredentials: Credentials;

	before((_t, done) => getCredentials(done));

	before(async () => {
		user = await createUser();
		userCredentials = await login(user.username, password);
	});

	after(() => deleteUser(user));

	it('should refuse livechat/monitors.create and keep the user without the monitor role', async (t) => {
		const target = await createUser();
		t.after(() => deleteUser(target));

		await request.post(api('livechat/monitors.create')).set(userCredentials).send({ username: target.username }).expect(403);

		const res = await request.get(api('users.info')).set(credentials).query({ userId: target._id }).expect(200);
		expect(res.body.user.roles).to.not.include('livechat-monitor');
	});
});

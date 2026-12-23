import { randomUUID } from 'node:crypto';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { LicenseImp, MockedLicenseBuilder } from '@rocket.chat/license';
import { expect } from 'chai';

const License = new LicenseImp();

describe('validateUserRoles', () => {
	let validateUserRoles: (typeof import('./validateUserRoles'))['validateUserRoles'];

	let previousEnv: string | undefined;

	before(async () => {
		mock.module('@rocket.chat/license', { exports: { License } });
		mock.module('../../../../server/lib/i18n', { exports: { i18n: { t: (key: string) => key } } });
		previousEnv = process.env.NODE_ENV;
		process.env.NODE_ENV = 'test';
		({ validateUserRoles } = await import('./validateUserRoles'));
	});

	after(() => {
		mock.restoreAll();
		if (previousEnv === undefined) {
			delete process.env.NODE_ENV;
		} else {
			process.env.NODE_ENV = previousEnv;
		}
	});

	beforeEach(async () => {
		// Two tests can build their licenses in the same millisecond, and setting an identical license again is rejected
		const license = new MockedLicenseBuilder().withGrantedTo({ name: randomUUID() });
		await License.setWorkspaceUrl('http://localhost:3000');
		License.setLicenseLimitCounter('activeUsers', () => 0);
		License.setLicenseLimitCounter('guestUsers', () => 0);
		License.setLicenseLimitCounter('roomsPerGuest', async () => 0);
		License.setLicenseLimitCounter('privateApps', () => 0);
		License.setLicenseLimitCounter('marketplaceApps', () => 0);
		License.setLicenseLimitCounter('monthlyActiveContacts', async () => 0);

		License.setLicenseLimitCounter('activeUsers', () => 1);

		license
			.withLimits('activeUsers', [
				{
					max: 1,
					behavior: 'prevent_action',
				},
			])
			.withLimits('guestUsers', [
				{
					max: 1,
					behavior: 'prevent_action',
				},
			]);

		await License.setLicense(await license.sign());
	});

	describe('Operating after activeUsers Limits', () => {
		beforeEach(async () => {
			License.setLicenseLimitCounter('activeUsers', () => 1);
		});

		describe('Adding a new user', () => {
			it('should  throw error when user is active as undefined', async () => {
				const user = {
					roles: ['user'],
				};

				await expect(validateUserRoles(user)).to.be.rejectedWith(ClientSafeError);
			});

			it('should not throw error when user is not active', async () => {
				const user = {
					active: false,
					type: 'user',
				};

				await expect(validateUserRoles(user)).to.be.fulfilled;
			});

			it('should not throw error when user is an app', async () => {
				const user = {
					active: true,
					type: 'app',
				};

				await expect(validateUserRoles(user)).to.be.fulfilled;
			});

			it('should not throw error when user is a bot', async () => {
				const user = {
					active: true,
					type: 'bot',
				};

				await expect(validateUserRoles(user)).to.be.fulfilled;
			});

			it('should not throw error when user is a guest', async () => {
				const user = {
					active: true,
					type: 'user',
					roles: ['guest'],
				};

				await expect(validateUserRoles(user)).to.be.fulfilled;
			});

			it('should throw error when user is active', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				await expect(validateUserRoles(user)).to.be.rejectedWith(ClientSafeError);
			});
		});

		describe('Editing an existing user', () => {
			beforeEach(async () => {
				License.setLicenseLimitCounter('guestUsers', () => 1);
			});
			afterEach(async () => {
				License.setLicenseLimitCounter('guestUsers', () => 0);
			});

			it('should throw an error when we try to activate a user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: false,
					type: 'user',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.rejectedWith(ClientSafeError);
			});

			it('should not throw an error when we try to deactivate a user', async () => {
				const user = {
					active: false,
					type: 'user',
				};
				const currentUser = {
					active: true,
					type: 'user',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
			});

			it('should not throw an error when we try to change an active user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: true,
					type: 'user',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
			});

			it('should throw an error when we try to convert a bot to a user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: true,
					type: 'bot',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.rejectedWith(ClientSafeError);
			});
		});
	});

	describe('Operating after guestUsers Limits', () => {
		beforeEach(async () => {
			License.setLicenseLimitCounter('guestUsers', () => 1);
		});

		it('should throw an error when we try to convert an user to guest', async () => {
			const user = {
				active: true,
				type: 'user',
				roles: ['guest'],
			};
			const currentUser = {
				active: true,
				type: 'user',
			};
			await expect(validateUserRoles(user, currentUser)).to.be.rejectedWith(ClientSafeError);
		});

		it('should  throw an error when we try to convert app to guest', async () => {
			const user = {
				active: true,
				type: 'user',
				roles: ['guest'],
			};
			const currentUser = {
				active: true,
				type: 'app',
			};
			await expect(validateUserRoles(user, currentUser)).to.be.rejectedWith(ClientSafeError);
		});

		it('should not throw an error when we try to edit a guest', async () => {
			const user = {
				active: true,
				type: 'user',
				roles: ['guest'],
			};
			const currentUser = {
				active: true,
				type: 'user',
				roles: ['guest'],
			};
			await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
		});
	});

	describe('Operating under activeUsers Limits', () => {
		beforeEach(async () => {
			License.setLicenseLimitCounter('activeUsers', () => 0);
		});

		describe('Adding a new user', () => {
			it('should not throw an error validating a regular user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				await expect(validateUserRoles(user)).to.be.fulfilled;
			});
		});

		describe('Editing an existing user', () => {
			it('should not throw an error when we try to activate a user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: false,
					type: 'user',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
			});

			it('should not throw an error when we try to convert a guest to a user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: true,
					type: 'user',
					roles: ['guest'],
				};
				await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
			});
			it('should not throw an error when we try to convert a bot to a user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: true,
					type: 'bot',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
			});
			it('should not throw an error when we try to convert an app to a user', async () => {
				const user = {
					active: true,
					type: 'user',
				};
				const currentUser = {
					active: true,
					type: 'app',
				};
				await expect(validateUserRoles(user, currentUser)).to.be.fulfilled;
			});
		});
	});
});

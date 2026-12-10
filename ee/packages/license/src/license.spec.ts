import { LicenseImp } from './index.js';
import { MockedLicenseBuilder, getReadyLicenseManager } from '../__tests__/MockedLicenseBuilder.js';

it('should not prevent if there is no license', async () => {
	const license = await getReadyLicenseManager();
	const result = await license.shouldPreventAction('activeUsers');
	expect(result).toBe(false);
});

it('should not prevent if the counter is under the limit', async () => {
	const licenseManager = await getReadyLicenseManager();

	const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
		{
			max: 10,
			behavior: 'prevent_action',
		},
	]);

	await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

	licenseManager.setLicenseLimitCounter('activeUsers', () => 5);
	await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
});

it('should not prevent actions if there is no limit set in the license', async () => {
	const licenseManager = await getReadyLicenseManager();

	const license = await new MockedLicenseBuilder();

	await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

	licenseManager.setLicenseLimitCounter('activeUsers', () => 5);
	licenseManager.setLicenseLimitCounter('monthlyActiveContacts', () => 5);
	await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
	await expect(licenseManager.shouldPreventAction('monthlyActiveContacts')).resolves.toBe(false);
});

it('should prevent if the counter is equal or over the limit', async () => {
	const licenseManager = await getReadyLicenseManager();

	const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
		{
			max: 10,
			behavior: 'prevent_action',
		},
	]);

	await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

	licenseManager.setLicenseLimitCounter('activeUsers', () => 10);
	await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);

	licenseManager.setLicenseLimitCounter('activeUsers', () => 11);
	await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
});

it('should not prevent an action if another limit is over the limit', async () => {
	const licenseManager = await getReadyLicenseManager();

	const license = await new MockedLicenseBuilder()
		.withLimits('activeUsers', [
			{
				max: 10,
				behavior: 'prevent_action',
			},
		])
		.withLimits('monthlyActiveContacts', [
			{
				max: 10,
				behavior: 'prevent_action',
			},
		]);

	await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

	licenseManager.setLicenseLimitCounter('activeUsers', () => 11);
	licenseManager.setLicenseLimitCounter('monthlyActiveContacts', () => 2);
	await expect(licenseManager.shouldPreventAction('monthlyActiveContacts')).resolves.toBe(false);
	await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
});

describe('Validate License Limits', () => {
	describe('prevent_action behavior', () => {
		describe('during the licensing apply', () => {
			it('should not trigger the event even if the counter is over the limit', async () => {
				const licenseManager = await getReadyLicenseManager();

				const preventActionCallback = jest.fn();

				const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
					{
						max: 10,
						behavior: 'prevent_action',
					},
				]);

				licenseManager.onBehaviorTriggered('prevent_action', preventActionCallback);
				licenseManager.setLicenseLimitCounter('activeUsers', () => 10);

				await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

				expect(preventActionCallback).toHaveBeenCalledTimes(0);
			});
		});
	});
	describe('fair usage behavior', () => {
		it('should change the `prevent_action` flag to true if the counter is equal or over the limit', async () => {
			const licenseManager = await getReadyLicenseManager();

			const fairUsageCallback = jest.fn();
			const preventActionCallback = jest.fn();

			licenseManager.onBehaviorTriggered('start_fair_policy', fairUsageCallback);
			licenseManager.onBehaviorTriggered('prevent_action', preventActionCallback);

			const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
				{
					max: 10,
					behavior: 'prevent_action',
				},
				{
					max: 10,
					behavior: 'start_fair_policy',
				},
			]);

			await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

			licenseManager.setLicenseLimitCounter('activeUsers', () => 5);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
			expect(fairUsageCallback).toHaveBeenCalledTimes(0);
			expect(preventActionCallback).toHaveBeenCalledTimes(0);

			preventActionCallback.mockClear();
			fairUsageCallback.mockClear();
			licenseManager.setLicenseLimitCounter('activeUsers', () => 10);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			expect(fairUsageCallback).toHaveBeenCalledTimes(1);
			expect(preventActionCallback).toHaveBeenCalledTimes(1);

			licenseManager.setLicenseLimitCounter('activeUsers', () => 11);
			preventActionCallback.mockClear();
			fairUsageCallback.mockClear();
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			expect(preventActionCallback).toHaveBeenCalledTimes(4);
			expect(fairUsageCallback).toHaveBeenCalledTimes(0);
		});
		it('should trigger the toggle event if the counter is under the limit', async () => {
			const licenseManager = await getReadyLicenseManager();

			const fairUsageCallback = jest.fn();
			const preventActionCallback = jest.fn();

			licenseManager.onBehaviorToggled('start_fair_policy', fairUsageCallback);
			licenseManager.onBehaviorTriggered('prevent_action', preventActionCallback);

			const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
				{
					max: 12,
					behavior: 'prevent_action',
				},
				{
					max: 10,
					behavior: 'start_fair_policy',
				},
			]);

			await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

			licenseManager.setLicenseLimitCounter('activeUsers', () => 12);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			expect(fairUsageCallback).toHaveBeenCalledTimes(1);
			expect(preventActionCallback).toHaveBeenCalledTimes(1);

			preventActionCallback.mockClear();
			fairUsageCallback.mockClear();
			licenseManager.setLicenseLimitCounter('activeUsers', () => 12);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			expect(fairUsageCallback).toHaveBeenCalledTimes(0);
			expect(preventActionCallback).toHaveBeenCalledTimes(1);

			preventActionCallback.mockClear();
			fairUsageCallback.mockClear();
			licenseManager.setLicenseLimitCounter('activeUsers', () => 5);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
			expect(fairUsageCallback).toHaveBeenCalledTimes(1);
			expect(preventActionCallback).toHaveBeenCalledTimes(0);
		});
	});

	describe('invalidate_license behavior', () => {
		it('should invalidate the license if the counter is over the limit', async () => {
			const licenseManager = await getReadyLicenseManager();

			const invalidateCallback = jest.fn();

			const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
				{
					max: 10,
					behavior: 'prevent_action',
				},
				{
					max: 10,
					behavior: 'invalidate_license',
				},
			]);

			licenseManager.on('invalidate', invalidateCallback);

			await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
			await expect(licenseManager.hasValidLicense()).toBe(true);

			licenseManager.setLicenseLimitCounter('activeUsers', () => 5);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
			await expect(licenseManager.hasValidLicense()).toBe(true);

			await licenseManager.setLicenseLimitCounter('activeUsers', () => 10);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			await expect(licenseManager.hasValidLicense()).toBe(true);
			expect(invalidateCallback).toHaveBeenCalledTimes(0);

			await licenseManager.setLicenseLimitCounter('activeUsers', () => 11);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(true);
			await expect(licenseManager.hasValidLicense()).toBe(false);
			expect(invalidateCallback).toHaveBeenCalledTimes(1);
		});
	});

	describe('prevent action for future limits', () => {
		it('should prevent if the counter plus the extra value is equal or over the limit', async () => {
			const licenseManager = await getReadyLicenseManager();

			const license = await new MockedLicenseBuilder().withLimits('activeUsers', [
				{
					max: 10,
					behavior: 'prevent_action',
				},
			]);

			const fairUsageCallback = jest.fn();
			const preventActionCallback = jest.fn();

			licenseManager.onBehaviorTriggered('start_fair_policy', fairUsageCallback);
			licenseManager.onBehaviorTriggered('prevent_action', preventActionCallback);

			await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

			licenseManager.setLicenseLimitCounter('activeUsers', () => 5);
			await expect(licenseManager.shouldPreventAction('activeUsers')).resolves.toBe(false);
			expect(fairUsageCallback).toHaveBeenCalledTimes(0);
			expect(preventActionCallback).toHaveBeenCalledTimes(0);

			for await (const extraCount of [1, 2, 3, 4, 5]) {
				await expect(licenseManager.shouldPreventAction('activeUsers', extraCount)).resolves.toBe(false);
				expect(fairUsageCallback).toHaveBeenCalledTimes(0);
				expect(preventActionCallback).toHaveBeenCalledTimes(0);
			}

			/**
			 * if we are testing the current count 10 should prevent the action, if we are testing the future count 10 should not prevent the action but 11
			 */

			await expect(licenseManager.shouldPreventAction('activeUsers', 6)).resolves.toBe(true);
			expect(fairUsageCallback).toHaveBeenCalledTimes(0);
			expect(preventActionCallback).toHaveBeenCalledTimes(0);
		});

		it('should check roomsPerGuest with per-user context', async () => {
			const licenseManager = await getReadyLicenseManager();
			const license = new MockedLicenseBuilder().withLimits('roomsPerGuest', [
				{
					max: 3,
					behavior: 'prevent_action',
				},
			]);

			await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

			licenseManager.setLicenseLimitCounter('roomsPerGuest', (context) => {
				switch (context?.userId) {
					case 'user1':
						return 2;
					case 'user2':
						return 3;
					default:
						return 0;
				}
			});

			await expect(licenseManager.shouldPreventAction('roomsPerGuest', 1, { userId: 'user1' })).resolves.toBe(false);
			await expect(licenseManager.shouldPreventAction('roomsPerGuest', 1, { userId: 'user2' })).resolves.toBe(true);
		});
	});
});

describe('License.getInfo', () => {
	describe('Marketplace Restrictions', () => {
		it('should respect the default if there is no license applied', async () => {
			const licenseManager = new LicenseImp();

			licenseManager.setLicenseLimitCounter('privateApps', () => 0);
			licenseManager.setLicenseLimitCounter('marketplaceApps', () => 0);

			expect(
				(
					await licenseManager.getInfo({
						limits: true,
						currentValues: false,
						license: false,
					})
				).limits,
			).toMatchObject({
				privateApps: { max: 0 },
				marketplaceApps: { max: 5 },
			});
		});

		it('should return unlimited if there is license but no limits', async () => {
			const licenseManager = await getReadyLicenseManager();

			const license = await new MockedLicenseBuilder();

			await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

			await expect(
				(
					await licenseManager.getInfo({
						limits: true,
						currentValues: false,
						license: false,
					})
				).limits,
			).toMatchObject({
				privateApps: { max: -1 },
				marketplaceApps: { max: -1 },
			});
		});
	});
});

describe('License.setLicense', () => {
	it('should trigger the validate event even if the module callback throws an error', async () => {
		const licenseManager = await getReadyLicenseManager();

		const validateCallback = jest.fn();
		const moduleCallback = jest.fn(() => {
			throw new Error('Error');
		});

		const syncCallback = jest.fn();

		licenseManager.on('validate', validateCallback);
		licenseManager.on('sync', syncCallback);
		licenseManager.on('module', moduleCallback);

		const license = await new MockedLicenseBuilder().withGrantedModules(['auditing']);

		await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);

		expect(validateCallback).toHaveBeenCalledTimes(1);
		expect(moduleCallback).toHaveBeenCalledTimes(1);
		expect(syncCallback).toHaveBeenCalledTimes(0);
	});

	it('should trigger the sync event only from the sync method', async () => {
		const licenseManager = await getReadyLicenseManager();

		const validateCallback = jest.fn();
		const moduleCallback = jest.fn();
		const syncCallback = jest.fn();

		licenseManager.on('validate', validateCallback);
		licenseManager.on('sync', syncCallback);
		licenseManager.on('module', moduleCallback);

		const license = await new MockedLicenseBuilder().withGrantedModules(['auditing']).withLimits('activeUsers', [
			{
				max: 10,
				behavior: 'disable_modules',
				modules: ['auditing'],
			},
		]);

		await expect(licenseManager.setLicense(await license.sign(), true)).resolves.toBe(true);

		expect(validateCallback).toHaveBeenCalledTimes(1);
		expect(moduleCallback).toHaveBeenCalledTimes(1);
		expect(syncCallback).toHaveBeenCalledTimes(0);

		validateCallback.mockClear();
		moduleCallback.mockClear();
		syncCallback.mockClear();

		licenseManager.setLicenseLimitCounter('activeUsers', () => 11);
		await licenseManager.revalidateLicense();

		expect(validateCallback).toHaveBeenCalledTimes(1);
		expect(moduleCallback).toHaveBeenCalledTimes(1);
		expect(syncCallback).toHaveBeenCalledTimes(1);
	});

	it('should trigger the sync event even if the module callback throws an error', async () => {
		const licenseManager = await getReadyLicenseManager();

		const validateCallback = jest.fn();
		const moduleCallback = jest.fn(() => {
			throw new Error('Error');
		});
		const syncCallback = jest.fn();

		licenseManager.on('validate', validateCallback);
		licenseManager.on('sync', syncCallback);
		licenseManager.on('module', moduleCallback);

		const license = await new MockedLicenseBuilder().withGrantedModules(['auditing']).withLimits('activeUsers', [
			{
				max: 10,
				behavior: 'disable_modules',
				modules: ['auditing'],
			},
		]);

		await expect(licenseManager.setLicense(await license.sign(), true)).resolves.toBe(true);

		expect(validateCallback).toHaveBeenCalledTimes(1);
		expect(moduleCallback).toHaveBeenCalledTimes(1);
		expect(syncCallback).toHaveBeenCalledTimes(0);

		validateCallback.mockClear();
		moduleCallback.mockClear();
		syncCallback.mockClear();

		licenseManager.setLicenseLimitCounter('activeUsers', () => 11);
		await licenseManager.revalidateLicense();

		expect(validateCallback).toHaveBeenCalledTimes(1);
		expect(moduleCallback).toHaveBeenCalledTimes(1);
		expect(syncCallback).toHaveBeenCalledTimes(1);
	});
});

describe('License.removeLicense', () => {
	it('should trigger the removed event', async () => {
		const licenseManager = await getReadyLicenseManager();

		const removeLicense = jest.fn();
		const moduleCallback = jest.fn();

		licenseManager.on('removed', removeLicense);

		licenseManager.onModule(moduleCallback);

		const license = await new MockedLicenseBuilder().withGrantedModules(['auditing', 'chat.rocket.test-addon']).withLimits('activeUsers', [
			{
				max: 10,
				behavior: 'disable_modules',
				modules: ['auditing'],
			},
		]);

		await expect(licenseManager.setLicense(await license.sign(), true)).resolves.toBe(true);
		expect(removeLicense).toHaveBeenCalledTimes(0);
		expect(moduleCallback).toHaveBeenNthCalledWith(1, {
			module: 'auditing',
			valid: true,
			external: false,
		});
		expect(moduleCallback).toHaveBeenNthCalledWith(2, {
			module: 'chat.rocket.test-addon',
			valid: true,
			external: true,
		});

		removeLicense.mockClear();
		moduleCallback.mockClear();
		licenseManager.remove();

		expect(removeLicense).toHaveBeenCalledTimes(1);
		expect(moduleCallback).toHaveBeenNthCalledWith(1, {
			module: 'auditing',
			valid: false,
			external: false,
		});
		expect(moduleCallback).toHaveBeenNthCalledWith(2, {
			module: 'chat.rocket.test-addon',
			valid: false,
			external: true,
		});

		expect(licenseManager.hasValidLicense()).toBe(false);
	});
});

describe('Offline license', () => {
	it('should not report an offline license when no license is applied', async () => {
		const licenseManager = await getReadyLicenseManager();

		expect(licenseManager.hasOfflineLicense()).toBe(false);
	});

	it('should not report an offline license for a standard license', async () => {
		const licenseManager = await getReadyLicenseManager();

		const license = await new MockedLicenseBuilder();

		await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);
		expect(licenseManager.hasOfflineLicense()).toBe(false);
	});

	it('should report an offline license when the license has the offline flag', async () => {
		const licenseManager = await getReadyLicenseManager();

		const license = await new MockedLicenseBuilder().withOffline();

		await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);
		expect(licenseManager.hasOfflineLicense()).toBe(true);
	});

	it('should stop reporting an offline license once the license is removed', async () => {
		const licenseManager = await getReadyLicenseManager();

		const license = await new MockedLicenseBuilder().withOffline();

		await expect(licenseManager.setLicense(await license.sign())).resolves.toBe(true);
		expect(licenseManager.hasOfflineLicense()).toBe(true);

		licenseManager.remove();
		expect(licenseManager.hasOfflineLicense()).toBe(false);
	});
});

it('should keep the workspace licensed while a renewed license validates', async () => {
	const licenseManager = await getReadyLicenseManager();
	const limits = [{ max: 100, behavior: 'invalidate_license' as const }];
	await licenseManager.setLicense(await new MockedLicenseBuilder().withLimits('activeUsers', limits).sign());

	let licensedWhileCounting = false;
	licenseManager.setLicenseLimitCounter('activeUsers', () => {
		licensedWhileCounting = licenseManager.hasValidLicense();
		return 0;
	});
	const renewed = await new MockedLicenseBuilder().withLimits('activeUsers', limits).withGrantedTo({ name: 'renewed' }).sign();
	await licenseManager.setLicense(renewed);

	expect(licensedWhileCounting).toBe(true);
	expect(licenseManager.encryptedLicense).toBe(renewed);
});

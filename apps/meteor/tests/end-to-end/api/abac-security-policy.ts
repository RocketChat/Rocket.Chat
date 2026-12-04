import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, credentials, getCredentials, request } from '../../data/api-data';
import { sleep } from '../../data/livechat/utils';
import { getSettingValueById, updateSetting } from '../../data/permissions.helper';
import { createRoom, deleteRoom } from '../../data/rooms.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

const northShield = readFileSync(
	path.resolve(__dirname, '../../../../../ee/packages/security-labels/src/fixtures/north-shield-policy.xml'),
	'utf8',
);
const NORTH_SHIELD_ID = '2.25.61167118399245373540641464296207614648.3.1';
const SETTLE_MS = 500;

(IS_EE ? describe : describe.skip)('[ABAC Security policy] (Enterprise Only)', () => {
	let user: TestUser<IUser>;
	let userCredentials: Credentials;

	const setLabelsEnabled = (value: boolean) => request.post(api('settings/ABAC_Security_Labels_Enabled')).set(credentials).send({ value });

	before((_t, done) => getCredentials(done));

	before(async () => {
		await updateSetting('ABAC_Enabled', true);
		await updateSetting('ABAC_PDP_Type', 'local');
		await sleep(SETTLE_MS);
		user = await createUser();
		userCredentials = await login(user.username, password);
	});

	after(async () => {
		await request.delete(api('abac/security-policy')).set(credentials);
		await updateSetting('ABAC_Enabled', false);
		await deleteUser(user);
	});

	describe('checking a SPIF', () => {
		it('returns the summary of a valid SPIF and stores nothing', async () => {
			const res = await request.post(api('abac/security-policy.check')).set(credentials).send({ xml: northShield }).expect(200);
			expect(res.body).to.include({ success: true, ok: true });
			expect(res.body.summary).to.include({ id: NORTH_SHIELD_ID, name: 'NORTH SHIELD', version: '3' });

			const active = await request.get(api('abac/security-policy')).set(credentials).expect(200);
			expect(active.body.policy).to.equal(null);
		});

		it('returns the reason a file is not a SPIF', async () => {
			const res = await request.post(api('abac/security-policy.check')).set(credentials).send({ xml: '<not-a-spif/>' }).expect(200);
			expect(res.body).to.include({ success: true, ok: false });
			expect(res.body.error).to.include({ code: 'wrong-type' });
		});

		it('refuses a user without the ABAC management permissions', async () => {
			await request.post(api('abac/security-policy.check')).set(userCredentials).send({ xml: northShield }).expect(403);
			await request.post(api('abac/security-policy')).set(userCredentials).send({ xml: northShield }).expect(403);
			await request.delete(api('abac/security-policy')).set(userCredentials).expect(403);
		});
	});

	describe('turning labels on', () => {
		it('is refused while no policy is active', async () => {
			await setLabelsEnabled(true).expect(400);
			expect(await getSettingValueById('ABAC_Security_Labels_Enabled')).to.equal(false);
		});
	});

	describe('activating, replacing and removing the policy', () => {
		it('activates a SPIF and returns its summary', async () => {
			const res = await request.post(api('abac/security-policy')).set(credentials).send({ xml: northShield }).expect(200);
			expect(res.body.summary).to.include({ id: NORTH_SHIELD_ID, version: '3' });
			expect(res.body.removedValues).to.deep.equal([]);

			const active = await request.get(api('abac/security-policy')).set(credentials).expect(200);
			expect(active.body.policy).to.include({ policyId: NORTH_SHIELD_ID, active: true });
			expect(active.body.policy).to.not.have.property('xml');
		});

		it('generates the attribute definitions and refuses editing them by hand', async () => {
			const keys = await request.get(api('abac/attributes.listKeys')).set(credentials).expect(200);
			expect(keys.body.data.map(({ key }: { key: string }) => key)).to.include.members(['classification', 'releasable-to']);

			await request
				.post(api('abac/attributes'))
				.set(credentials)
				.send({ key: 'dept', values: ['eng'] })
				.expect(400);
		});

		it('lists the assignable attributes with their rules and names the policy', async () => {
			const res = await request.get(api('abac/attributes.listAssignable')).set(credentials).expect(200);
			const rules = Object.fromEntries(res.body.attributes.map(({ key, rule }: { key: string; rule?: string }) => [key, rule]));
			expect(rules).to.include({ 'classification': 'ordered', 'releasable-to': 'anyOf', 'special-category': 'allOf' });
			expect(res.body.policy).to.include({ name: 'NORTH SHIELD', version: '3' });
		});

		it('lets labels be turned on once a policy is active', async () => {
			await setLabelsEnabled(true).expect(200);
			expect(await getSettingValueById('ABAC_Security_Labels_Enabled')).to.equal(true);
		});

		describe("a room's labels", () => {
			let rid: string;
			const secret = { policyId: NORTH_SHIELD_ID, classification: 4, categories: [] };
			const roomLabels = (body: unknown, as: Credentials = credentials) =>
				request
					.post(api(`abac/rooms/${rid}/security-labels`))
					.set(as)
					.send(body);
			const systemMessages = async () => {
				const res = await request.get(api('groups.history')).set(credentials).query({ roomId: rid }).expect(200);
				return res.body.messages.map(({ t }: { t?: string }) => t).filter((t: string | undefined) => t?.startsWith('abac-security-labels'));
			};

			before(async () => {
				const res = await createRoom({ type: 'p', name: `labels-${Date.now()}` });
				rid = res.body.group._id;
			});

			after(() => deleteRoom({ type: 'p', roomId: rid }));

			it('offers what a default label may be made of', async () => {
				const res = await request
					.get(api(`abac/rooms/${rid}/security-labels/options`))
					.set(credentials)
					.query({ for: 'room' })
					.expect(200);
				expect(res.body.options.policyId).to.equal(NORTH_SHIELD_ID);
				expect(res.body.options.classifications.map(({ name }: { name: string }) => name)).to.include('SECRET');
			});

			it('describes a label with its markings', async () => {
				const res = await request.post(api('abac/security-labels/describe')).set(credentials).send({ label: secret }).expect(200);
				expect(res.body.valid).to.equal(true);
				expect(res.body.marking.text).to.include('SECRET');
			});

			it('turns labels on with a default label and says so in the room', async () => {
				await roomLabels({ enabled: true, defaultLabel: secret }).expect(200);

				const info = await request.get(api('rooms.info')).set(credentials).query({ roomId: rid }).expect(200);
				expect(info.body.room.securityLabels).to.deep.equal({ enabled: true, defaultLabel: secret });
				expect(await systemMessages()).to.deep.equal(['abac-security-labels-enabled']);
			});

			it('refuses an invalid default label', async () => {
				const res = await roomLabels({ enabled: true, defaultLabel: { ...secret, classification: 99 } }).expect(400);
				expect(res.body).to.include({ errorType: 'error-security-label-invalid' });
			});

			it('refuses someone who may not edit the room attributes', async () => {
				await roomLabels({ enabled: false }, userCredentials).expect(403);
			});

			it('turns labels off', async () => {
				await roomLabels({ enabled: false }).expect(200);
				expect(await systemMessages()).to.deep.equal(['abac-security-labels-disabled', 'abac-security-labels-enabled']);
			});
		});

		it('refuses the active version again', async () => {
			const res = await request.post(api('abac/security-policy')).set(credentials).send({ xml: northShield }).expect(400);
			expect(res.body).to.include({ errorType: 'error-security-policy-invalid' });
		});

		it('replaces it with a newer version', async () => {
			const res = await request
				.post(api('abac/security-policy'))
				.set(credentials)
				.send({ xml: northShield.replace('version="3"', 'version="4"') })
				.expect(200);
			expect(res.body.summary).to.include({ version: '4' });
		});

		it('removes it, which turns labels off', async () => {
			await request.delete(api('abac/security-policy')).set(credentials).expect(200);

			const active = await request.get(api('abac/security-policy')).set(credentials).expect(200);
			expect(active.body.policy).to.equal(null);
			expect(await getSettingValueById('ABAC_Security_Labels_Enabled')).to.equal(false);
		});

		it('refuses removing it again', async () => {
			const res = await request.delete(api('abac/security-policy')).set(credentials).expect(400);
			expect(res.body).to.include({ errorType: 'error-security-policy-not-active' });
		});
	});

	describe('while ABAC is off', () => {
		before(async () => {
			await updateSetting('ABAC_Enabled', false);
			await sleep(SETTLE_MS);
		});

		after(async () => {
			await updateSetting('ABAC_Enabled', true);
			await sleep(SETTLE_MS);
		});

		it('refuses to check or activate a SPIF', async () => {
			const check = await request.post(api('abac/security-policy.check')).set(credentials).send({ xml: northShield }).expect(400);
			expect(check.body).to.include({ errorType: 'error-abac-not-enabled' });
			await request.post(api('abac/security-policy')).set(credentials).send({ xml: northShield }).expect(400);
		});
	});
});

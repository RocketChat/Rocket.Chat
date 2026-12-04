import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IMessage, ISecurityLabel, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import { MongoClient } from 'mongodb';

import { addAbacAttributesToUserDirectly, setRoomAbacAttributesDirectly } from '../../data/abac.helper';
import { api, credentials, getCredentials, request } from '../../data/api-data';
import { getMessageById, updateMessage } from '../../data/chat.helper';
import { sleep } from '../../data/livechat/utils';
import { updateSetting } from '../../data/permissions.helper';
import { addUserToRoom, createRoom, deleteRoom } from '../../data/rooms.helper';
import { adminUsername, password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, getUserByUsername, login } from '../../data/users.helper';
import { IS_EE, URL_MONGODB } from '../../e2e/config/constants';

const northShield = readFileSync(
	path.resolve(__dirname, '../../../../../ee/packages/security-labels/src/fixtures/north-shield-policy.xml'),
	'utf8',
);
const NORTH_SHIELD_ID = '2.25.61167118399245373540641464296207614648.3.1';
const SETTLE_MS = 500;

const classified = (classification: number): ISecurityLabel => ({ policyId: NORTH_SHIELD_ID, classification, categories: [] });
const RESTRICTED = classified(2);
const SECRET = classified(4);
const TOP_SECRET = classified(5);

(IS_EE ? describe : describe.skip)('[ABAC Security labels on send] (Enterprise Only)', () => {
	let connection: MongoClient;
	let rid: string;
	let unlabelledRid: string;
	let member: TestUser<IUser>;
	let memberCredentials: Credentials;

	const send = (message: Partial<IMessage>, as: Credentials = credentials) =>
		request
			.post(api('chat.sendMessage'))
			.set(as)
			.send({ message: { rid, msg: 'labelled', ...message } });

	const roomLabels = (body: object, roomId = rid) =>
		request
			.post(api(`abac/rooms/${roomId}/security-labels`))
			.set(credentials)
			.send(body)
			.expect(200);

	before((_t, done) => getCredentials(done));

	before(async () => {
		connection = await MongoClient.connect(URL_MONGODB);
		await updateSetting('ABAC_Enabled', true);
		await updateSetting('ABAC_PDP_Type', 'local');
		await sleep(SETTLE_MS);
		await request.post(api('abac/security-policy')).set(credentials).send({ xml: northShield }).expect(200);
		await updateSetting('ABAC_Security_Labels_Enabled', true);
		await updateSetting('ABAC_Security_Labels_Required', true);
		await updateSetting('ABAC_Security_Labels_Default_Room_Label', 'none');
		await sleep(SETTLE_MS);

		const admin = await getUserByUsername(adminUsername);
		await addAbacAttributesToUserDirectly(connection, admin._id, [{ key: 'classification', values: ['TOP SECRET'] }]);
		member = await createUser();
		memberCredentials = await login(member.username, password);
		await addAbacAttributesToUserDirectly(connection, member._id, [{ key: 'classification', values: ['SECRET'] }]);

		rid = (await createRoom({ type: 'p', name: `labels-send-${Date.now()}` })).body.group._id;
		await setRoomAbacAttributesDirectly(connection, rid, [{ key: 'classification', values: ['SECRET'] }]);
		await addUserToRoom({ usernames: [member.username], rid, type: 'p' });
		await roomLabels({ enabled: true });

		unlabelledRid = (await createRoom({ type: 'p', name: `labels-off-${Date.now()}` })).body.group._id;
	});

	after(async () => {
		await deleteRoom({ type: 'p', roomId: rid });
		await deleteRoom({ type: 'p', roomId: unlabelledRid });
		await deleteUser(member);
		const admin = await getUserByUsername(adminUsername);
		await addAbacAttributesToUserDirectly(connection, admin._id, []);
		await request.delete(api('abac/security-policy')).set(credentials);
		await updateSetting('ABAC_Enabled', false);
		await connection.close();
	});

	describe('chat.sendMessage', () => {
		it('stores the label its sender chose, with what a reader must hold', async () => {
			const res = await send({ securityLabel: SECRET }, memberCredentials).expect(200);

			const stored = await getMessageById({ msgId: res.body.message._id });
			expect(stored.securityLabel).to.include({ policyId: NORTH_SHIELD_ID, classification: 4 });
			expect(stored.securityLabelMeta).to.include({ source: 'sender', policyVersion: '3' });
			expect(stored.securityAccess).to.deep.include({ policyId: NORTH_SHIELD_ID, classification: 4 });
		});

		it('replaces whatever reader requirement the client sent', async () => {
			const forged = { policyId: NORTH_SHIELD_ID, classification: 1, required: [], anyOf: [] };
			const res = await send({ securityLabel: SECRET, securityAccess: forged } as Partial<IMessage>).expect(200);

			const stored = await getMessageById({ msgId: res.body.message._id });
			expect(stored.securityAccess?.classification).to.equal(4);
		});

		it('refuses a message without a label while labels are required', async () => {
			const res = await send({}).expect(400);
			expect(res.body).to.include({ errorType: 'error-security-label-required' });
		});

		const refusals = [
			{ name: 'an invalid label', securityLabel: { ...SECRET, classification: 99 }, byMember: false, code: 'error-security-label-invalid' },
			{
				name: 'a label under another policy',
				securityLabel: { ...SECRET, policyId: '2.999.1' },
				byMember: false,
				code: 'error-security-label-invalid',
			},
			{ name: 'a label above the sender clearance', securityLabel: TOP_SECRET, byMember: true, code: 'error-security-label-not-cleared' },
			{
				name: 'a label above the room clearance',
				securityLabel: TOP_SECRET,
				byMember: false,
				code: 'error-security-label-not-allowed-in-room',
			},
		];

		refusals.forEach(({ name, securityLabel, byMember, code }) => {
			it(`refuses ${name}`, async () => {
				const res = await send({ securityLabel }, byMember ? memberCredentials : credentials).expect(400);
				expect(res.body).to.include({ errorType: code });
			});
		});

		it('refuses a label in a room without labels', async () => {
			const res = await send({ rid: unlabelledRid, securityLabel: SECRET }).expect(400);
			expect(res.body).to.include({ errorType: 'error-security-labels-not-enabled-in-room' });
			await send({ rid: unlabelledRid }).expect(200);
		});

		it('labels a thread reply like any other message', async () => {
			const parent = await send({ securityLabel: SECRET }).expect(200);
			const reply = await send({ tmid: parent.body.message._id, securityLabel: RESTRICTED }).expect(200);

			expect((await getMessageById({ msgId: reply.body.message._id })).securityLabel?.classification).to.equal(2);
		});
	});

	describe('defaults', () => {
		after(async () => {
			await roomLabels({ enabled: true });
			await updateSetting('ABAC_Security_Labels_Default_Room_Label', 'none');
		});

		it("labels a message without a label with the room's default", async () => {
			await roomLabels({ enabled: true, defaultLabel: RESTRICTED });

			const res = await send({}).expect(200);
			const stored = await getMessageById({ msgId: res.body.message._id });
			expect(stored.securityLabel?.classification).to.equal(2);
			expect(stored.securityLabelMeta?.source).to.equal('room-default');
		});

		it('gives messages sent through chat.postMessage the same default', async () => {
			const res = await request.post(api('chat.postMessage')).set(credentials).send({ roomId: rid, text: 'posted' }).expect(200);
			expect((await getMessageById({ msgId: res.body.message._id })).securityLabel?.classification).to.equal(2);
		});

		it('falls back to the lowest classification the sender may use when the room has no default', async () => {
			await roomLabels({ enabled: true });
			await updateSetting('ABAC_Security_Labels_Default_Room_Label', 'lowest');
			await sleep(SETTLE_MS);

			const res = await send({}, memberCredentials).expect(200);
			const stored = await getMessageById({ msgId: res.body.message._id });
			expect(stored.securityLabel?.classification).to.equal(1);
			expect(stored.securityLabelMeta?.source).to.equal('workspace-default');
		});
	});

	describe('editing', () => {
		it('keeps the label a message was sent with', async () => {
			const res = await send({ securityLabel: SECRET }).expect(200);
			const msgId = res.body.message._id;

			await updateMessage({ msgId, roomId: rid, updatedMessage: 'edited' }).expect(200);
			await request
				.post(api('chat.update'))
				.set(credentials)
				.send({ roomId: rid, msgId, text: 'edited again', securityLabel: RESTRICTED })
				.expect((response) => expect(response.status).to.be.oneOf([200, 400]));

			const stored = await getMessageById({ msgId });
			expect(stored.securityLabel?.classification).to.equal(4);
		});
	});

	describe('when labels are not required', () => {
		before(async () => {
			await updateSetting('ABAC_Security_Labels_Required', false);
			await sleep(SETTLE_MS);
		});

		after(async () => {
			await updateSetting('ABAC_Security_Labels_Required', true);
		});

		it('lets a message without a label through unlabelled', async () => {
			const res = await send({}).expect(200);
			expect(await getMessageById({ msgId: res.body.message._id })).to.not.have.property('securityLabel');
		});
	});
});

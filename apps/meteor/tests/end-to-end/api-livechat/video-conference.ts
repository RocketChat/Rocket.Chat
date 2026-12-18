import { after, before, describe, it } from 'node:test';

import type { ILivechatVisitor, IMessage, IOmnichannelRoom, SettingValue } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, credentials, getCredentials, request } from '../../data/api-data';
import { cleanupApps, installTestApp } from '../../data/apps/helper';
import {
	closeOmnichannelRoom,
	createAgent,
	deleteVisitor,
	fetchMessages,
	makeAgentAvailable,
	startANewLivechatRoomAndTakeIt,
} from '../../data/livechat/rooms';
import { getSettingValueById, updateSetting } from '../../data/permissions.helper';
import { IS_EE } from '../../e2e/config/constants';

const joinUrlsIn = (messages: IMessage[], callId: string) =>
	messages
		.filter(({ t }) => t === 'videoconf')
		.flatMap(({ blocks = [] }) => blocks)
		.flatMap((block) => (block.type === 'actions' && block.blockId === callId ? block.elements : []))
		.flatMap((element) => (element.type === 'button' && element.url ? [element.url] : []));

(IS_EE ? describe : describe.skip)('LIVECHAT - video conference', () => {
	let room: IOmnichannelRoom;
	let visitor: ILivechatVisitor;
	let originalProvider: SettingValue;
	let originalLivechatEnabled: SettingValue;

	before((_t, done) => getCredentials(done));

	before(async () => {
		await cleanupApps();
		await installTestApp();
		originalProvider = await getSettingValueById('VideoConf_Default_Provider');
		originalLivechatEnabled = await getSettingValueById('Livechat_enabled');
		await updateSetting('Livechat_enabled', true);
		await updateSetting('VideoConf_Default_Provider', 'test');
		await createAgent();
		await makeAgentAvailable();
		({ room, visitor } = await startANewLivechatRoomAndTakeIt());
	});

	after(async () => {
		await closeOmnichannelRoom(room._id);
		await deleteVisitor(visitor.token);
		await updateSetting('VideoConf_Default_Provider', originalProvider);
		await updateSetting('Livechat_enabled', originalLivechatEnabled);
		await cleanupApps();
	});

	it('should start a livechat call that posts its join URL to the room', async () => {
		const res = await request.post(api('video-conference.start')).set(credentials).send({ roomId: room._id }).expect(200);

		expect(res.body.data).to.include({ type: 'livechat', providerName: 'test' });

		const [joinUrl] = joinUrlsIn(await fetchMessages(room._id, visitor.token), res.body.data.callId);
		expect(joinUrl).to.be.a('string').that.includes(res.body.data.callId);
	});
});

import { hashLoginToken } from '@rocket.chat/account-utils';
import { InstanceStatus } from '@rocket.chat/instance-status';
import { getHeader } from '@rocket.chat/tools';
import { Meteor } from 'meteor/meteor';

import { getLoginOptions } from '../lib/auth/ILoginAttempt';
import type { ILoginAttempt } from '../lib/auth/ILoginAttempt';
import { loginHooks } from '../lib/auth/login/hooks';
import { deviceManagementEvents } from '../services/device-management/events';
import { sauEvents } from '../services/sauMonitor/events';

loginHooks.onLogin((info: ILoginAttempt) => {
	const {
		connection: { httpHeaders },
	} = info;

	if (!info.user) {
		return;
	}

	const options = getLoginOptions(info);
	const resume = options && 'resume' in options ? options.resume : undefined;
	const loginToken = resume ? hashLoginToken(resume) : '';
	const instanceId = InstanceStatus.id();
	const clientAddress = info.connection.clientAddress || getHeader(httpHeaders, 'x-real-ip');
	const userAgent = getHeader(httpHeaders, 'user-agent');
	const host = getHeader(httpHeaders, 'host');

	sauEvents.emit('sau.accounts.login', {
		userId: info.user._id,
		instanceId,
		userAgent,
		loginToken,
		connectionId: info.connection.id,
		clientAddress,
		host,
	});

	if (!loginToken) {
		deviceManagementEvents.emit('device-login', { userId: info.user._id, userAgent, clientAddress });
	}
});

loginHooks.onLogout((info) => {
	if (!info.user) {
		return;
	}

	sauEvents.emit('sau.accounts.logout', { userId: info.user._id, sessionId: info.connection.id });
});

Meteor.onConnection((connection) => {
	connection.onClose(async () => {
		sauEvents.emit('sau.socket.disconnected', { connectionId: connection.id, instanceId: InstanceStatus.id() });
	});
});

Meteor.onConnection((connection) => {
	sauEvents.emit('sau.socket.connected', { instanceId: InstanceStatus.id(), connectionId: connection.id });
});

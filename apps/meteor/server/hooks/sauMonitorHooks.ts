import type { ILoginAttempt } from '@rocket.chat/accounts';
import { getLoginOptions, hashLoginToken, loginHooks } from '@rocket.chat/accounts';
import { InstanceStatus } from '@rocket.chat/instance-status';
import { getHeader } from '@rocket.chat/tools';
import { Meteor } from 'meteor/meteor';

import { deviceManagementEvents } from '../services/device-management/events';
import { sauEvents } from '../services/sauMonitor/events';

const getResumeToken = (info: ILoginAttempt): string | undefined => {
	const options: unknown = Array.isArray(info.methodArguments) ? getLoginOptions(info) : undefined;
	if (typeof options !== 'object' || options === null || !('resume' in options) || typeof options.resume !== 'string') {
		return undefined;
	}

	return options.resume;
};

loginHooks.onLogin((info: ILoginAttempt) => {
	if (!info.user) {
		return;
	}

	const { connection } = info;
	const httpHeaders = connection?.httpHeaders ?? {};

	const resume = getResumeToken(info);
	const loginToken = resume ? hashLoginToken(resume) : '';
	const instanceId = InstanceStatus.id();
	const clientAddress = connection?.clientAddress || getHeader(httpHeaders, 'x-real-ip');
	const userAgent = getHeader(httpHeaders, 'user-agent');
	const host = getHeader(httpHeaders, 'host');

	sauEvents.emit('sau.accounts.login', {
		userId: info.user._id,
		instanceId,
		userAgent,
		loginToken,
		connectionId: connection?.id ?? '',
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

	sauEvents.emit('sau.accounts.logout', { userId: info.user._id, sessionId: info.connection?.id ?? '' });
});

Meteor.onConnection((connection) => {
	connection.onClose(async () => {
		sauEvents.emit('sau.socket.disconnected', { connectionId: connection.id, instanceId: InstanceStatus.id() });
	});
});

Meteor.onConnection((connection) => {
	sauEvents.emit('sau.socket.connected', { instanceId: InstanceStatus.id(), connectionId: connection.id });
});

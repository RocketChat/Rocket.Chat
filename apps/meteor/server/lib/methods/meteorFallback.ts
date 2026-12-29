import { DDP } from 'meteor/ddp';
import { DDPCommon } from 'meteor/ddp-common';
import { Meteor } from 'meteor/meteor';

import { createMeteorInvocation } from '../utils/createMeteorInvocation';
import { setUnregisteredMethodCall } from './invokeMethod';

// the methods of Meteor's accounts packages, untraced as before: their arguments carry credentials
setUnregisteredMethodCall(({ userId, token, connection }, name, params) => {
	if (connection) {
		return createMeteorInvocation(connection, userId, token).applyInvocation(() => Meteor.callAsync(name, ...params));
	}
	if (!userId) {
		return Meteor.callAsync(name, ...params);
	}
	const invocation = new DDPCommon.MethodInvocation({ connection: null, isSimulation: false, userId });
	return DDP._CurrentInvocation.withValue(invocation, () => Meteor.callAsync(name, ...params));
});

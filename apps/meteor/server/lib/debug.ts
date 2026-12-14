import type { RootMiddleware } from '@rocket.chat/http-router';
import { InstanceStatus } from '@rocket.chat/instance-status';
import { Logger } from '@rocket.chat/logger';
import { tracerActiveSpan } from '@rocket.chat/tracing';
import { Meteor } from 'meteor/meteor';

import { getMethodArgs } from './logger/logPayloads';
import { metrics } from './metrics';
import { settings } from '../settings';
import { getModifiedHttpHeaders } from './shared/getModifiedHttpHeaders';

const logger = new Logger('Meteor');

let Log_Trace_Methods: boolean | undefined;
let Log_Trace_Subscriptions: boolean | undefined;
settings.watch<boolean>('Log_Trace_Methods', (value) => {
	Log_Trace_Methods = value;
});
settings.watch<boolean>('Log_Trace_Subscriptions', (value) => {
	Log_Trace_Subscriptions = value;
});

let Log_Trace_Methods_Filter: RegExp | undefined;
let Log_Trace_Subscriptions_Filter: RegExp | undefined;
settings.watch<string>('Log_Trace_Methods_Filter', (value) => {
	Log_Trace_Methods_Filter = value ? new RegExp(value) : undefined;
});
settings.watch<string>('Log_Trace_Subscriptions_Filter', (value) => {
	Log_Trace_Subscriptions_Filter = value ? new RegExp(value) : undefined;
});

const traceConnection = (
	enable: boolean | undefined,
	filter: RegExp | undefined,
	name: string | null,
	connection: Meteor.Connection | null,
	userId: string | null,
) => {
	if (!enable) {
		return;
	}

	if (filter && !filter.test(String(name))) {
		return;
	}

	if (connection) {
		console.log(name, {
			id: connection.id,
			clientAddress: connection.clientAddress,
			httpHeaders: getModifiedHttpHeaders(connection.httpHeaders),
			userId,
		});
	} else {
		console.log(name, 'no-connection');
	}
};

type Method = (this: Meteor.MethodThisType, ...args: unknown[]) => unknown;
const wrapMethods = function (name: string, originalHandler: Method, methodsMap: Partial<Record<string, Method>>) {
	methodsMap[name] = function (...originalArgs) {
		traceConnection(Log_Trace_Methods, Log_Trace_Methods_Filter, name, this.connection, this.userId);

		const method = name === 'stream' ? `${name}:${String(originalArgs[0])}` : name;

		const meteorMethodLabels = {
			method,
			has_connection: String(this.connection != null),
			has_user: String(this.userId != null),
		};

		const end = metrics.meteorMethods.startTimer(meteorMethodLabels);
		const endHistogram = metrics.meteorMethodsSeconds.startTimer(meteorMethodLabels);

		logger.method({
			method,
			userId: Meteor.userId(),
			userAgent: this.connection?.httpHeaders['user-agent'],
			referer: this.connection?.httpHeaders.referer,
			remoteIP: this.connection?.clientAddress,
			instanceId: InstanceStatus.id(),
			...getMethodArgs(name, originalArgs),
		});

		return tracerActiveSpan(
			`Method ${name}`,
			{
				attributes: {
					method: name,
					userId: this.userId ?? undefined,
				},
			},
			async () => {
				const result = await originalHandler.apply(this, originalArgs);
				end();
				endHistogram();
				return result;
			},
		);
	};
};

const originalMeteorMethods = Meteor.methods;

Meteor.methods = function (methodMap: Partial<Record<string, Method>>) {
	Object.entries(methodMap).forEach(([name, handler]) => {
		if (handler) wrapMethods(name, handler, methodMap);
	});
	originalMeteorMethods(methodMap);
};

const originalMeteorPublish = Meteor.publish;

Meteor.publish = function (name, func) {
	return originalMeteorPublish(name, function (...args) {
		traceConnection(Log_Trace_Subscriptions, Log_Trace_Subscriptions_Filter, name, this.connection, this.userId);

		logger.subscription({
			publication: name,
			userId: this.userId,
			userAgent: this.connection?.httpHeaders['user-agent'],
			referer: this.connection?.httpHeaders.referer,
			remoteIP: this.connection?.clientAddress,
			instanceId: InstanceStatus.id(),
		});

		const end = metrics.meteorSubscriptions.startTimer({ subscription: String(name) });
		const endHistogram = metrics.meteorSubscriptionsSeconds.startTimer({ subscription: String(name) });

		const originalReady: (...args: unknown[]) => void = this.ready;
		this.ready = function () {
			end();
			endHistogram();
			return originalReady.apply(this, args);
		};

		return func.apply(this, args);
	});
};

export const instanceIdHeader: RootMiddleware = async (c, next) => {
	c.env.outgoing.setHeader('X-Instance-ID', InstanceStatus.id());
	return next();
};

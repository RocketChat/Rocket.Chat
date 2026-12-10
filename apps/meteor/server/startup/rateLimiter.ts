import { Logger } from '@rocket.chat/logger';
import _ from 'underscore';

import { metrics } from '../lib/metrics';
import type { ExceededReply, RateLimitMatch } from '../lib/rateLimiting/RateLimiter';
import type { DdpCall } from '../lib/rateLimiting/ddpRateLimiter';
import { ddpRateLimiter, hasOwnLimit } from '../lib/rateLimiting/ddpRateLimiter';
import { settings } from '../settings';

const logger = new Logger('RateLimiter');

type ExceededLog = { msg: string; reply: ExceededReply; input: DdpCall };

const rateLimiterConsoleLog = ({ msg, reply, input }: ExceededLog) => {
	console.warn('DDP RATE LIMIT:', msg);
	console.warn(JSON.stringify({ reply, input }, null, 2));
};

const rateLimiterLogger = ({ msg, reply, input }: ExceededLog) => logger.info({ msg, reply, input });

const rateLimiterLog = String(process.env.RATE_LIMITER_LOGGER) === 'console' ? rateLimiterConsoleLog : rateLimiterLogger;

const checkNameNonStream = (name: string) => Boolean(name) && !hasOwnLimit(name) && !name.startsWith('stream-');
const checkNameForStream = (name: string) => Boolean(name) && !hasOwnLimit(name) && name.startsWith('stream-');

const messages = {
	IP: 'address',
	User: 'userId',
	Connection: 'connectionId',
	User_By_Method: 'userId per method',
	Connection_By_Method: 'connectionId per method',
} as const;

type LimitName = keyof typeof messages;

// what a limit or an interval of 0, or an unset one, stands for
const DEFAULT_REQUESTS_ALLOWED = 10;
const DEFAULT_INTERVAL_TIME = 1000;

const ruleIds: Record<string, number> = {};

const onExceeded = (msg: string, name: LimitName) => (reply: ExceededReply, input: DdpCall) => {
	rateLimiterLog({ msg, reply, input });
	const rateLimitLabels = {
		limit_name: name,
		user_id: String(input.userId),
		client_address: String(input.clientAddress),
		type: input.type,
		name: input.name,
		connection_id: input.connectionId,
	};
	metrics.ddpRateLimitExceeded.inc(rateLimitLabels);
	metrics.ddpRateLimitExceededTotal.inc(rateLimitLabels);
};

const reconfigureLimit = (name: LimitName, match: RateLimitMatch<DdpCall>, factor = 1) => {
	if (ruleIds[name + factor]) {
		ddpRateLimiter.removeRule(ruleIds[name + factor]);
	}

	if (!settings.get(`DDP_Rate_Limit_${name}_Enabled`)) {
		return;
	}

	ruleIds[name + factor] = ddpRateLimiter.addRule({
		match,
		numRequestsAllowed: settings.get<number>(`DDP_Rate_Limit_${name}_Requests_Allowed`) * factor || DEFAULT_REQUESTS_ALLOWED,
		intervalTime: settings.get<number>(`DDP_Rate_Limit_${name}_Interval_Time`) * factor || DEFAULT_INTERVAL_TIME,
		onExceeded: onExceeded(`limit by ${messages[name]}`, name),
	});
};

const configIP = _.debounce(() => {
	reconfigureLimit('IP', {
		clientAddress: (clientAddress) => clientAddress !== '127.0.0.1',
	});
}, 1000);

const configUser = _.debounce(() => {
	reconfigureLimit('User', {
		userId: (userId) => userId != null,
	});
}, 1000);

const configConnection = _.debounce(() => {
	reconfigureLimit('Connection', {
		connectionId: () => true,
	});
}, 1000);

const configUserByMethod = _.debounce(() => {
	reconfigureLimit('User_By_Method', {
		type: () => true,
		name: checkNameNonStream,
		userId: (userId) => userId != null,
	});
	reconfigureLimit(
		'User_By_Method',
		{
			type: () => true,
			name: checkNameForStream,
			userId: (userId) => userId != null,
		},
		4,
	);
}, 1000);

const configConnectionByMethod = _.debounce(() => {
	reconfigureLimit('Connection_By_Method', {
		type: () => true,
		name: checkNameNonStream,
		connectionId: () => true,
	});
	reconfigureLimit(
		'Connection_By_Method',
		{
			type: () => true,
			name: checkNameForStream,
			connectionId: () => true,
		},
		4,
	);
}, 1000);

if (!process.env.TEST_MODE) {
	settings.watchByRegex(/^DDP_Rate_Limit_IP_.+/, configIP);
	settings.watchByRegex(/^DDP_Rate_Limit_User_[^B].+/, configUser);
	settings.watchByRegex(/^DDP_Rate_Limit_Connection_[^B].+/, configConnection);
	settings.watchByRegex(/^DDP_Rate_Limit_User_By_Method_.+/, configUserByMethod);
	settings.watchByRegex(/^DDP_Rate_Limit_Connection_By_Method_.+/, configConnectionByMethod);
}

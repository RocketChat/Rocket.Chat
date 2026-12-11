import type { IRoom } from '@rocket.chat/core-typings';

import type RFC2813 from '.';
import type { IrcUser } from '../../irc-bridge/IrcUser';

type Membership = { room: Pick<IRoom, 'name'>; user: IrcUser };
export type LocalCommands = {
	registerUser: IrcUser;
	joinChannel: Membership;
	joinedChannel: Membership;
	leftChannel: Membership;
	sentMessage: { user: IrcUser; to: string; message: string };
	disconnected: { user: IrcUser };
};

export type LocalCommand = { [K in keyof LocalCommands]: [command: K, parameters: LocalCommands[K]] }[keyof LocalCommands];

type Handlers = { [K in keyof LocalCommands]: (this: RFC2813, parameters: LocalCommands[K], handler: RFC2813) => void };

function ircProfile(user: IrcUser) {
	const irc = user.profile?.irc;
	if (!irc) throw new TypeError('Missing IRC profile');
	return irc;
}

function registerUser(this: RFC2813, parameters: LocalCommands['registerUser']) {
	const { name } = parameters;
	const { nick, username } = ircProfile(parameters);

	this.write({
		prefix: this.config.server.name,
		command: 'NICK',
		parameters: [nick, 1, username, 'irc.rocket.chat', 1, '+i'],
		trailer: name,
	});
}

function joinChannel(this: RFC2813, parameters: LocalCommands['joinChannel']) {
	const {
		room: { name: roomName },
		user,
	} = parameters;
	const { nick } = ircProfile(user);

	this.write({
		prefix: this.config.server.name,
		command: 'NJOIN',
		parameters: [`#${roomName}`],
		trailer: nick,
	});
}

function joinedChannel(this: RFC2813, parameters: LocalCommands['joinedChannel'], handler: RFC2813) {
	const roomName = parameters.room?.name;
	const nick = parameters.user?.profile?.irc?.nick;

	if (!roomName) {
		handler.log('Skipping room with no name.');
		return;
	}

	if (!nick) {
		handler.log('Skipping user with no irc nick.');
		return;
	}

	this.write({
		prefix: nick,
		command: 'JOIN',
		parameters: [`#${roomName}`],
	});
}

function leftChannel(this: RFC2813, parameters: LocalCommands['leftChannel']) {
	const {
		room: { name: roomName },
		user,
	} = parameters;
	const { nick } = ircProfile(user);

	this.write({
		prefix: nick,
		command: 'PART',
		parameters: [`#${roomName}`],
	});
}

function sentMessage(this: RFC2813, parameters: LocalCommands['sentMessage']) {
	const { user, to, message } = parameters;
	const { nick } = ircProfile(user);

	// oxlint-disable-next-line no-control-regex
	const lines = message.toString().split(/\r\n|\r|\n|\u0007/);
	for (const line of lines) {
		this.write({
			prefix: nick,
			command: 'PRIVMSG',
			parameters: [to],
			trailer: line,
		});
	}
}

function disconnected(this: RFC2813, parameters: LocalCommands['disconnected']) {
	const { user } = parameters;
	const { nick } = ircProfile(user);

	this.write({
		prefix: nick,
		command: 'QUIT',
	});
}

const handlers: Handlers = { registerUser, joinChannel, joinedChannel, leftChannel, sentMessage, disconnected };

export default handlers;

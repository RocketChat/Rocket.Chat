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

type Handlers = { [K in keyof LocalCommands]: (this: RFC2813, params: LocalCommands[K]) => void };

function ircProfile(user: IrcUser) {
	const irc = user.profile?.irc;
	if (!irc) throw new TypeError('Missing IRC profile');
	return irc;
}

const handlers: Handlers = {
	registerUser(user) {
		const { nick, username } = ircProfile(user);
		this.write({
			prefix: this.config.server.name,
			command: 'NICK',
			parameters: [nick, 1, username, 'irc.rocket.chat', 1, '+i'],
			trailer: user.name,
		});
	},
	joinChannel({ room, user }) {
		const { nick } = ircProfile(user);
		this.write({ prefix: this.config.server.name, command: 'NJOIN', parameters: [`#${room.name}`], trailer: nick });
	},
	joinedChannel({ room, user }) {
		if (!room?.name) {
			this.log('Skipping room with no name.');
			return;
		}
		const nick = user?.profile?.irc?.nick;
		if (!nick) {
			this.log('Skipping user with no irc nick.');
			return;
		}
		this.write({ prefix: nick, command: 'JOIN', parameters: [`#${room.name}`] });
	},
	leftChannel({ room, user }) {
		const { nick } = ircProfile(user);
		this.write({ prefix: nick, command: 'PART', parameters: [`#${room.name}`] });
	},
	sentMessage({ user, to, message }) {
		const { nick } = ircProfile(user);
		// oxlint-disable-next-line no-control-regex
		for (const line of message.split(/\r\n|\r|\n|\u0007/))
			this.write({ prefix: nick, command: 'PRIVMSG', parameters: [to], trailer: line });
	},
	disconnected({ user }) {
		const { nick } = ircProfile(user);
		this.write({ prefix: nick, command: 'QUIT' });
	},
};
export default handlers;

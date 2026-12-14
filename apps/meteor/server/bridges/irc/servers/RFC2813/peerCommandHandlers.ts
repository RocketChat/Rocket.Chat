import type RFC2813 from '.';
import type parseMessage from './parseMessage';
import type * as peerHandlers from '../../irc-bridge/peerHandlers';

type Message = ReturnType<typeof parseMessage>;
type PeerArgs = { [K in keyof typeof peerHandlers]: Parameters<(typeof peerHandlers)[K]>[0] } & { userRegistered: { name: string } };
export type PeerCommand<K extends keyof PeerArgs = keyof PeerArgs> = { [P in K]: { identifier: P; args: PeerArgs[P] } }[K];

function PASS(this: RFC2813) {
	this.log('Received PASS command, continue registering...');

	this.registerSteps.push('PASS');
}

function SERVER(this: RFC2813, parsedMessage: Message) {
	this.log('Received SERVER command, waiting for first PING...');

	this.serverPrefix = parsedMessage.prefix;

	this.registerSteps.push('SERVER');
}

function PING(this: RFC2813) {
	if (!this.isRegistered && this.registerSteps.length === 2) {
		this.log('Received first PING command, server is registered!');

		this.isRegistered = true;

		this.emit('registered');
	}

	this.write({
		prefix: this.config.server.name,
		command: 'PONG',
		parameters: [this.config.server.name],
	});
}

function NICK(this: RFC2813, parsedMessage: Message) {
	let command: PeerCommand<'userRegistered' | 'nickChanged'> | undefined;

	// Check if the message comes from the server,
	// which means it is a new user
	if (parsedMessage.prefix === this.serverPrefix) {
		command = {
			identifier: 'userRegistered',
			args: {
				nick: parsedMessage.args[0],
				username: parsedMessage.args[2],
				host: parsedMessage.args[3],
				name: parsedMessage.args[6],
			},
		};
	} else if (parsedMessage.nick !== undefined) {
		// Otherwise, it is a nick change
		command = {
			identifier: 'nickChanged',
			args: {
				nick: parsedMessage.nick,
				newNick: parsedMessage.args[0],
			},
		};
	}

	return command;
}

function JOIN(parsedMessage: Message) {
	if (parsedMessage.prefix === undefined) return;
	const command: PeerCommand<'joinedChannel'> = {
		identifier: 'joinedChannel',
		args: {
			roomName: parsedMessage.args[0].substring(1),
			nick: parsedMessage.prefix,
		},
	};

	return command;
}

function PART(parsedMessage: Message) {
	if (parsedMessage.prefix === undefined) return;
	const command: PeerCommand<'leftChannel'> = {
		identifier: 'leftChannel',
		args: {
			roomName: parsedMessage.args[0].substring(1),
			nick: parsedMessage.prefix,
		},
	};

	return command;
}

function PRIVMSG(parsedMessage: Message) {
	if (parsedMessage.prefix === undefined) return;
	const command: PeerCommand<'sentMessage'> = {
		identifier: 'sentMessage',
		args: {
			nick: parsedMessage.prefix,
			message: parsedMessage.args[1],
			...(parsedMessage.args[0][0] === '#' ? { roomName: parsedMessage.args[0].substring(1) } : { recipientNick: parsedMessage.args[0] }),
		},
	};

	return command;
}

function QUIT(parsedMessage: Message) {
	if (parsedMessage.prefix === undefined) return;
	const command: PeerCommand<'disconnected'> = {
		identifier: 'disconnected',
		args: {
			nick: parsedMessage.prefix,
		},
	};

	return command;
}

export default { PASS, SERVER, PING, NICK, JOIN, PART, PRIVMSG, QUIT };

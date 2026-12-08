/**
 * This file is part of https://github.com/martynsmith/node-irc
 * by https://github.com/martynsmith
 */

import replyFor from './codes';

type ParsedMessage = {
	prefix?: string;
	nick?: string;
	user?: string;
	host?: string;
	server?: string;
	command: string;
	rawCommand: string;
	commandType: string;
	args: string[];
};

/**
 * parseMessage(line, stripColors)
 *
 * takes a raw "line" from the IRC server and turns it into an object with
 * useful keys
 * @param {String} line Raw message from IRC server.
 * @return {Object} A parsed message object.
 */
export default function parseMessage(line: string): ParsedMessage {
	const message: ParsedMessage = { command: '', rawCommand: '', commandType: 'normal', args: [] };
	let match;

	// Parse prefix
	match = line.match(/^:([^ ]+) +/);
	if (match) {
		message.prefix = match[1];
		line = line.replace(/^:[^ ]+ +/, '');
		match = message.prefix.match(/^([_a-zA-Z0-9~[\]\\`^{}|-]*)(!([^@]+)@(.*))?$/);
		if (match) {
			message.nick = match[1];
			message.user = match[3];
			message.host = match[4];
		} else {
			message.server = message.prefix;
		}
	}

	// Parse command
	match = line.match(/^([^ ]+) */);
	if (!match) {
		throw new Error('Missing IRC command');
	}
	message.command = match[1];
	message.rawCommand = match[1];

	line = line.replace(/^[^ ]+ +/, '');

	if (replyFor[message.rawCommand]) {
		message.command = replyFor[message.rawCommand].name;
		message.commandType = replyFor[message.rawCommand].type;
	}

	let middle;
	let trailing: string | undefined;

	// Parse parameters
	match = line.match(/(.*?)(?:^:|\s+:)(.*)/);
	if (match) {
		middle = match[1].trimEnd();
		trailing = match[2];
	} else {
		middle = line;
	}

	if (middle.length) {
		message.args = middle.split(/ +/);
	}

	if (trailing?.length) {
		message.args.push(trailing);
	}

	return message;
}

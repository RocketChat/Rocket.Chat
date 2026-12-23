import { Users, Rooms } from '@rocket.chat/models';

import { settings } from '../../settings';
import { notifyBugsnag } from '../bugsnag';
import { sendMessage } from '../messages/sendMessage';

class ErrorHandler {
	reporting: boolean;

	rid: string | null;

	lastError: string | null;

	constructor() {
		this.reporting = false;
		this.rid = null;
		this.lastError = null;
	}

	async getRoomId(roomName: string): Promise<string | null> {
		if (!roomName) {
			return null;
		}
		const room = await Rooms.findOneByName(roomName.replace('#', ''), { projection: { _id: 1, t: 1 } });
		if (!room || (room.t !== 'c' && room.t !== 'p')) {
			return null;
		}
		return room._id;
	}

	async trackError(message: string, stack?: string): Promise<void> {
		if (!this.reporting || !this.rid || this.lastError === message) {
			return;
		}
		this.lastError = message;
		const user = await Users.findOneById('rocket.cat');

		if (stack) {
			message = `${message}\n\`\`\`\n${stack}\n\`\`\``;
		}

		await sendMessage(user, { msg: message }, { _id: this.rid });
	}
}

export const errorHandler = new ErrorHandler();

settings.watch<string>('Log_Exceptions_to_Channel', async (value) => {
	errorHandler.rid = null;
	const roomName = value.trim();

	const rid = await errorHandler.getRoomId(roomName);

	errorHandler.reporting = Boolean(rid);
	errorHandler.rid = rid;
});

function errorDetails(error: unknown): string | undefined {
	if (error instanceof Error) {
		return error.toString();
	}
	if (typeof error === 'string') {
		return error;
	}
	return undefined;
}

export function reportException(message: string, error: unknown): void {
	void errorHandler.trackError(message, errorDetails(error));
	notifyBugsnag(message, error);
}

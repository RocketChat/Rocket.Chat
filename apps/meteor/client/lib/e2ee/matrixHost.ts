import { connectMatrixHost } from '@rocket.chat/e2ee-matrix/host';
import { t } from 'i18next';

import { Messages } from '../../stores/Messages';
import { Rooms } from '../../stores/Rooms';
import { clearMatrixOutbox, enqueueMatrixText, hasMatrixPending } from '../chats/matrixOutbox';
import { updateMatrixThreadCache } from '../chats/matrixThreadCache';
import { onClientMessageReceived } from '../onClientMessageReceived';
import { sdk } from '../SDKClient';
import { settings } from '../settings';
import './matrixStorage';

connectMatrixHost({
	get rest() {
		return sdk.rest;
	},
	messages: {
		get: (id) => Messages.state.get(id),
		all: () => Messages.state.records.values(),
		store: (message) => Messages.state.store(message),
		update: (matches, change) => {
			if (Messages.state.some(matches)) Messages.state.update(matches, change);
		},
	},
	threads: { update: updateMatrixThreadCache },
	rooms: { get: (rid) => Rooms.state.get(rid) },
	outbox: {
		has: hasMatrixPending,
		clear: () => clearMatrixOutbox(),
		restore: (submission, sealed, failure) => enqueueMatrixText(submission, { sealed, ts: sealed.ts }, failure),
	},
	onMessageReceived: (transform) => onClientMessageReceived.use(transform),
	getMediaLimit: () => settings.peek<number>('FileUpload_MaxFileSize') ?? 0,
	getVerificationText: () => t('Federation_Matrix_Verify_event'),
});

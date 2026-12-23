import type { IEncryptedContentFederation } from '@rocket.chat/core-typings';
import type { MatrixAccountOperations, MatrixRoomOperations } from '@rocket.chat/rest-typings';

// The owner, not the crypto device, binds a send to the current room authorization.
type RoomSend<K extends 'send' | 'verificationSend'> = {
	body: Omit<MatrixRoomOperations[K]['body'], 'revision' | 'audience'> & { revision?: never; audience?: never };
	result: MatrixRoomOperations[K]['result'];
};

export type DeviceOperations = Omit<MatrixAccountOperations, 'info'> & {
	send: RoomSend<'send'>;
	verificationEvents: MatrixRoomOperations['verificationEvents'];
	verificationSend: RoomSend<'verificationSend'>;
	verificationEvent: {
		body: IEncryptedContentFederation;
		result: MatrixRoomOperations['verificationSend']['result'];
	};
};

export type DeviceCall = { [K in keyof DeviceOperations]: [op: K, body: DeviceOperations[K]['body']] }[keyof DeviceOperations];
export type MatrixRequest = <Call extends DeviceCall>(...call: Call) => Promise<DeviceOperations[Call[0]]['result']>;

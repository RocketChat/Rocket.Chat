import type { IMatrixRoomEncryption, IMessage } from '@rocket.chat/core-typings';
import type { MatrixOperations, DeviceStatus } from '@rocket.chat/federation-sdk';

export type { MatrixOperations };

type Empty = Record<string, never>;
type Operation<Body, Result> = { body: Body; result: Result };
type Room = { userId: string; roomId: string; peers: string[]; membership?: string };
type Revision = { deviceRevision: string; audience: string };
type EncryptedRoom = Room & Revision & { encryption: IMatrixRoomEncryption };
type ClearRoom = Room & { encryption: null; deviceRevision?: never; audience?: never };
type Verification = { type: string; content: Record<string, unknown> };

export type MatrixAccountOperations = Omit<MatrixOperations, 'send' | 'resetIdentity'> & {
	info: Operation<Empty, { userId: string; status: DeviceStatus; identityReset?: true; diagnostics?: true }>;
};

export type MatrixRoomOperations = Pick<MatrixOperations, 'query' | 'claim'> & {
	info: Operation<Empty, EncryptedRoom | ClearRoom>;
	readInfo: Operation<Empty, EncryptedRoom>;
	delivery: Operation<{ messageId: string; sessionId: string; ciphertextHash: string }, { status: 'accepted' | 'absent' | 'conflict' }>;
	send: Operation<MatrixOperations['send']['body'] & { audience: string; revision: string }, MatrixOperations['send']['result']>;
	historyAbsences: Operation<{ messageIds: string[] }, { uid: string; roomId: string; events: string[] }>;
	quote: Operation<{ eventId: string }, { message: IMessage | null }>;
	verificationEvents: Operation<Empty, { events: (Verification & { event_id: string; origin_server_ts: number; sender: string })[] }>;
	verificationSend: Operation<Verification & { audience: string; revision: string }, { event_id: string }>;
};

type RequestFor<Operations extends Record<string, Operation<unknown, unknown>>> = {
	[Op in keyof Operations]: { deviceId: string; op: Op; body: Operations[Op]['body'] };
}[keyof Operations];

export type MatrixDeviceRequest =
	| (RequestFor<MatrixAccountOperations> & { rid?: never })
	| (RequestFor<MatrixRoomOperations> & { rid: string });

export type MatrixDeviceResult<T extends MatrixDeviceRequest> = T extends { rid: string; op: infer Op extends keyof MatrixRoomOperations }
	? MatrixRoomOperations[Op]['result']
	: T extends { op: infer Op extends keyof MatrixAccountOperations }
		? MatrixAccountOperations[Op]['result']
		: never;

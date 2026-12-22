import type { Room } from 'livekit-client';

/** This server's own SFU: where the reader publishes, and where the other members of this server do. */
export const OWN_SFU = { local: true } as const;

/** Another homeserver's SFU in a federated call, where the members that homeserver hosts publish. */
export type RemoteSFU = {
	local: false;
	/** Tells one remote SFU from another; made by `createRemoteSFU` from the server name and transport. */
	key: string;
	serverName: string;
	transport: string;
};

export const createRemoteSFU = (serverName: string, transport: string): RemoteSFU => ({
	local: false,
	key: JSON.stringify([serverName, transport]),
	serverName,
	transport,
});

/** The SFU a connection leads to. */
export type CallSFU = typeof OWN_SFU | RemoteSFU;

/** A connection the call holds, and the SFU it leads to. */
export type CallConnection = { sfu: CallSFU; room: Room };

/** A subscribe-only connection to another homeserver's SFU. */
export type RemoteSFUConnection = { sfu: RemoteSFU; room: Room };

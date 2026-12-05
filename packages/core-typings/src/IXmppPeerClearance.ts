import type { IAbacAttributeDefinition } from './IAbacAttribute';
import type { IRocketChatRecord } from './IRocketChatRecord';

/**
 * What a remote XMPP domain is cleared for: attributes of the active security policy, read as a clearance the same way
 * a user's are. A domain without a record is cleared for nothing.
 */
export interface IXmppPeerClearance extends IRocketChatRecord {
	/** The remote domain, normalized */
	_id: string;
	abacAttributes: IAbacAttributeDefinition[];
	updatedBy: { _id: string; username?: string };
}

import type { IRocketChatRecord } from './IRocketChatRecord';
import type { UserStatus } from './UserStatus';

export interface IVisitorPhone {
	phoneNumber: string;
}

export interface IVisitorLastChat {
	_id: string;
	ts: Date;
}

export interface IVisitorEmail {
	address: string;
}

export interface IVisitorExternalIdentifier {
	appId: string;
	entityId: string;
	metadata?: Record<string, unknown>;
}

export interface IGuestHistoryLease {
	id: string;
	expiresAt: Date;
	worker?: { scope: string; pid: number };
}

export interface ILivechatVisitor extends IRocketChatRecord {
	/** Internal synchronization state used while guest history is being cleaned up. */
	__guestHistoryCleanup?: {
		active?: boolean;
		owner?: IGuestHistoryLease & { sweeping?: boolean };
		leases?: IGuestHistoryLease[];
	};
	username: string;
	ts: Date;
	token: string;
	department?: string;
	name?: string;
	phone?: IVisitorPhone[] | null;
	lastChat?: IVisitorLastChat;
	userAgent?: string;
	ip?: string;
	host?: string;
	visitorEmails?: IVisitorEmail[];
	externalIds?: IVisitorExternalIdentifier[];
	status?: UserStatus;
	lastAgent?: {
		username: string;
		agentId: string;
		ts: Date;
	};
	livechatData?: Record<string, unknown>;
	contactManager?: {
		_id?: string;
		username: string;
		name?: string;
		emails?: { address: string }[];
	};
	activity?: string[];
	disabled?: boolean;
}

export interface ILivechatVisitorDTO {
	id?: string;
	token: string;
	name?: string;
	email?: string;
	department?: string;
	phone?: string;
	username?: string;
	customFields?: {
		key: string;
		value: string;
		overwrite: boolean;
	}[];
	connectionData?: {
		httpHeaders: Record<string, string | string[] | undefined>;
	};
}

export const isILivechatVisitor = (a: any): a is ILivechatVisitor => typeof a?.token === 'string';

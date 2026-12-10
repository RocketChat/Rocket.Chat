import type { RocketChatRecordDeleted, IAuditLog } from '@rocket.chat/core-typings';
import { BaseRaw, type TrashStore } from '@rocket.chat/models';
import type { Db } from 'mongodb';

export class AuditLogRaw extends BaseRaw<IAuditLog> {
	constructor(db: Db, trash?: TrashStore<RocketChatRecordDeleted<IAuditLog>>) {
		super(db, 'audit_log', trash);
	}
}

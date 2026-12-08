import { getDb, registerModel } from '@rocket.chat/models';

import { AuditLogRaw } from './raw/AuditLog';
import { trash } from '../../../server/database/trash';

registerModel('IAuditLogModel', new AuditLogRaw(getDb(), trash));

import { getDb, registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { AuditLogRaw } from './raw/AuditLog';

registerModel('IAuditLogModel', new AuditLogRaw(getDb(), trash));

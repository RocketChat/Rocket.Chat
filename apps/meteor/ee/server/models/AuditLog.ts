import { registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { db } from '../../../server/database/utils';
import { AuditLogRaw } from './raw/AuditLog';

registerModel('IAuditLogModel', new AuditLogRaw(db, trash));

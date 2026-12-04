import { registerModel } from '@rocket.chat/models';

import { LivechatDepartmentEE } from './raw/LivechatDepartment';
import { trash } from '../../../server/database/trash';
import { db } from '../../../server/database/utils';

registerModel('ILivechatDepartmentModel', new LivechatDepartmentEE(db, trash));

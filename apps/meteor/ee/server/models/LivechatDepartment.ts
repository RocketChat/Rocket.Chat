import { getDb, registerModel } from '@rocket.chat/models';

import { LivechatDepartmentEE } from './raw/LivechatDepartment';
import { trash } from '../../../server/database/trash';

registerModel('ILivechatDepartmentModel', new LivechatDepartmentEE(getDb(), trash));

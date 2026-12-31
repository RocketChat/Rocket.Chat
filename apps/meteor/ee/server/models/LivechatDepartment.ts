import { getDb, registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { LivechatDepartmentEE } from './raw/LivechatDepartment';

registerModel('ILivechatDepartmentModel', new LivechatDepartmentEE(getDb(), trash));

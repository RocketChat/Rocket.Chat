import { registerModel } from '@rocket.chat/models';

import { UsersEE } from './raw/Users';
import { trash } from '../../../server/database/trash';
import { db } from '../../../server/database/utils';

registerModel('IUsersModel', new UsersEE(db, trash));

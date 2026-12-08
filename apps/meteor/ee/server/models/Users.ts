import { getDb, registerModel } from '@rocket.chat/models';

import { UsersEE } from './raw/Users';
import { trash } from '../../../server/database/trash';

registerModel('IUsersModel', new UsersEE(getDb(), trash));

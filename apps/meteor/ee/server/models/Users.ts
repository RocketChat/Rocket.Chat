import { getDb, registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { UsersEE } from './raw/Users';

registerModel('IUsersModel', new UsersEE(getDb(), trash));

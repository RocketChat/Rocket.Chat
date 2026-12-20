import { registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { db } from '../../../server/database/utils';
import { LivechatRoomsRawEE } from './raw/LivechatRooms';

registerModel('ILivechatRoomsModel', new LivechatRoomsRawEE(db, trash));

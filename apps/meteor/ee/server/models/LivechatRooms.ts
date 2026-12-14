import { registerModel } from '@rocket.chat/models';

import { LivechatRoomsRawEE } from './raw/LivechatRooms';
import { trash } from '../../../server/database/trash';
import { db } from '../../../server/database/utils';

registerModel('ILivechatRoomsModel', new LivechatRoomsRawEE(db, trash));

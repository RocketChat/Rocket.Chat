import { getDb, registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { LivechatRoomsRawEE } from './raw/LivechatRooms';

registerModel('ILivechatRoomsModel', new LivechatRoomsRawEE(getDb(), trash));

import { getDb, registerModel } from '@rocket.chat/models';

import { LivechatRoomsRawEE } from './raw/LivechatRooms';
import { trash } from '../../../server/database/trash';

registerModel('ILivechatRoomsModel', new LivechatRoomsRawEE(getDb(), trash));

import { getDb, registerModel } from '@rocket.chat/models';

import { LivechatUnitRaw } from './raw/LivechatUnit';

registerModel('ILivechatUnitModel', new LivechatUnitRaw(getDb()));

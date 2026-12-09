import { getDb, registerModel } from '@rocket.chat/models';

import { LivechatInquiryRawEE } from './raw/LivechatInquiry';
import { trash } from '../../../server/database/trash';

registerModel('ILivechatInquiryModel', new LivechatInquiryRawEE(getDb(), trash));

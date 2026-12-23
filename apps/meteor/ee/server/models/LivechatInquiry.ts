import { getDb, registerModel } from '@rocket.chat/models';

import { trash } from '../../../server/database/trash';
import { LivechatInquiryRawEE } from './raw/LivechatInquiry';

registerModel('ILivechatInquiryModel', new LivechatInquiryRawEE(getDb(), trash));

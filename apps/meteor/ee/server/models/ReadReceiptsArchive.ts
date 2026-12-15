import { registerModel } from '@rocket.chat/models';

import { db } from '../../../server/database/utils';
import { ReadReceiptsArchiveRaw } from './raw/ReadReceiptsArchive';

registerModel('IReadReceiptsArchiveModel', new ReadReceiptsArchiveRaw(db));

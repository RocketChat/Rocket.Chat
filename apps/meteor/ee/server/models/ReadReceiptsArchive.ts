import { getDb, registerModel } from '@rocket.chat/models';

import { ReadReceiptsArchiveRaw } from './raw/ReadReceiptsArchive';

registerModel('IReadReceiptsArchiveModel', new ReadReceiptsArchiveRaw(getDb()));

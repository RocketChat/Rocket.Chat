import { settings } from '../../../settings';
import { RocketChatFile } from '../../media/file';

const path = settings.get<string>('ImportFile_FileSystemPath');

export const RocketChatImportFileInstance = new RocketChatFile.FileSystem({
	absolutePath: path?.trim() ? path : '/tmp/rocketchat-importer',
});

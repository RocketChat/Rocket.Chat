import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path, { join } from 'node:path';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IExportOperation, IUser } from '@rocket.chat/core-typings';
import { ExportOperations, UserDataFiles } from '@rocket.chat/models';

import * as dataExport from '../../lib/dataExport';
import { settings } from '../../settings';

export const requestDataDownload = async ({
	userData,
	fullExport = false,
}: {
	userData: IUser;
	fullExport?: boolean;
}): Promise<{
	requested: boolean;
	exportOperation: IExportOperation;
	url: string | null;
	pendingOperationsBeforeMyRequest: number;
}> => {
	const currentUserData = userData;

	if (!currentUserData) {
		throw new ClientSafeError('error-invalid-user', 'Invalid user');
	}

	const userId = currentUserData._id;

	const lastOperation = await ExportOperations.findLastOperationByUser(userId, fullExport);
	const yesterday = new Date();
	yesterday.setUTCDate(yesterday.getUTCDate() - 1);
	const reusableOperation =
		lastOperation && lastOperation.createdAt > yesterday && lastOperation.status !== 'skipped' ? lastOperation : null;

	const requestDay = reusableOperation ? reusableOperation.createdAt : new Date();
	const pendingOperationsBeforeMyRequestCount = await ExportOperations.countAllPendingBeforeMyRequest(requestDay);

	if (reusableOperation) {
		if (reusableOperation.status === 'completed') {
			const file = reusableOperation.fileId
				? await UserDataFiles.findOneById(reusableOperation.fileId)
				: await UserDataFiles.findLastFileByUser(userId);
			if (file) {
				return {
					requested: false,
					exportOperation: reusableOperation,
					url: dataExport.getPath(file._id),
					pendingOperationsBeforeMyRequest: pendingOperationsBeforeMyRequestCount,
				};
			}
		}

		return {
			requested: false,
			exportOperation: reusableOperation,
			url: null,
			pendingOperationsBeforeMyRequest: pendingOperationsBeforeMyRequestCount,
		};
	}

	const tempFolder = settings.get<string | undefined>('UserData_FileSystemPath')?.trim() || (await mkdtemp(join(tmpdir(), 'userData')));

	const exportOperation = {
		status: 'preparing',
		userId: currentUserData._id,
		roomList: undefined,
		fileList: [],
		generatedFile: undefined,
		fullExport,
		userData: currentUserData,
		userNameTable: {},
	} as unknown as IExportOperation; // @todo yikes!

	const id = await ExportOperations.create(exportOperation);
	exportOperation._id = id;

	const folderName = path.join(tempFolder, id);

	const assetsFolder = path.join(folderName, 'assets');

	exportOperation.exportPath = folderName;
	exportOperation.assetsPath = assetsFolder;
	exportOperation.status = 'pending';

	await ExportOperations.updateOperation(exportOperation);

	return {
		requested: true,
		exportOperation,
		url: null,
		pendingOperationsBeforeMyRequest: pendingOperationsBeforeMyRequestCount,
	};
};

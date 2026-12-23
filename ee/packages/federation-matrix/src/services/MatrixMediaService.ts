import crypto from 'crypto';

import type { IUploadDetails } from '@rocket.chat/apps-engine/definition/uploads/IUploadDetails';
import { Upload } from '@rocket.chat/core-services';
import type { IUpload } from '@rocket.chat/core-typings';
import { federationSDK, roomIdSchema } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';
import { Avatars, Rooms, Uploads } from '@rocket.chat/models';

import { hasPrivateMegolmMembership } from '../events/room';
import { extractDomainFromMatrixUserId } from '../helpers/extractDomainFromMatrixUserId';

const logger = new Logger('federation-matrix:media-service');

export class MatrixMediaService {
	static generateMXCUri(fileId: string, serverName: string): string {
		return `mxc://${serverName}/${fileId}`;
	}

	static parseMXCUri(mxcUri: string): { serverName: string; mediaId: string } | null {
		const match = mxcUri.match(/^mxc:\/\/([^/]+)\/(.+)$/);
		if (!match) {
			logger.error({ mxcUri, msg: 'Invalid MXC URI format' });
			return null;
		}
		return {
			serverName: match[1],
			mediaId: match[2],
		};
	}

	static async prepareLocalFileForMatrix(fileId: string, serverName: string, matrixRoomId: string): Promise<string> {
		try {
			const file = await Uploads.findOneById(fileId);
			if (!file) {
				logger.error({ msg: 'File not found in database', fileId });
				throw new Error(`File ${fileId} not found`);
			}

			if (file.federation?.encrypted) throw new Error('Cannot attach encrypted media to a clear message');
			if (file.federation?.mxcUri) {
				return file.federation.mxcUri;
			}

			const mxcUri = this.generateMXCUri(fileId, serverName);

			await Uploads.setFederationInfo(fileId, {
				mrid: matrixRoomId,
				mxcUri,
				serverName,
				mediaId: fileId,
			});

			return mxcUri;
		} catch (err) {
			logger.error({ msg: 'Error preparing file for Matrix', err });
			throw err;
		}
	}

	static async getLocalFileForMatrixNode(mediaId: string, serverName: string, origin?: string): Promise<IUpload | null> {
		try {
			// try to find an avatar with the given mediaId as etag first, the index tends to be smaller
			const avatarFile = await Avatars.findOneByETag(mediaId);
			if (avatarFile) {
				return avatarFile;
			}

			const file = await Uploads.findByFederationMediaIdAndServerName(mediaId, serverName);
			if (!file) {
				const legacy = await Uploads.findOneById(mediaId);
				return legacy?.federation?.encrypted ? null : legacy;
			}
			if (!file.federation?.encrypted) return file;

			// Only opaque upload metadata may become multipart headers on another homeserver.
			if (
				!origin ||
				!file.complete ||
				!file.rid ||
				!/^[a-f0-9]{32}$/.test(mediaId) ||
				file.name !== `${mediaId}.bin` ||
				file.type !== 'application/octet-stream' ||
				file.federation.mxcUri !== this.generateMXCUri(mediaId, serverName)
			)
				return null;
			// Invites and world-readable history must not grant access to encrypted attachments.
			const room = await Rooms.findOneById(file.rid, { projection: { t: 1, federated: 1, federation: 1 } });
			if (
				!room?.federated ||
				room.federation?.mrid !== file.federation.mrid ||
				room.federation.encryption?.algorithm !== 'm.megolm.v1.aes-sha2'
			) {
				return null;
			}
			const state = await federationSDK.getLatestRoomState(roomIdSchema.parse(file.federation.mrid));
			for (const key of state.keys()) {
				if (!key.startsWith('m.room.member:@')) continue;
				const mxid = key.slice('m.room.member:'.length);
				if (extractDomainFromMatrixUserId(mxid) === origin && hasPrivateMegolmMembership(room.t, state, mxid)) return file;
			}
			return null;
		} catch (err) {
			logger.error({ msg: 'Error retrieving local file', err });
			return null;
		}
	}

	static async uploadFromAppService(params: {
		buffer: Buffer;
		fileName: string;
		mimeType: string;
		userId: string;
	}): Promise<{ mediaId: string; mxcUri: string }> {
		try {
			const serverName = federationSDK.getConfig('serverName');
			const mediaId = crypto.randomUUID().replace(/-/g, ''); // TODO maybe change to @rocket.chat/random ?
			const mxcUri = this.generateMXCUri(mediaId, serverName);

			await Upload.uploadFile({
				userId: params.userId,
				buffer: params.buffer,
				details: {
					name: params.fileName,
					size: params.buffer.length,
					type: params.mimeType,
					rid: '',
					userId: params.userId,
				},
				federation: {
					mxcUri,
					mrid: '',
					serverName,
					mediaId,
				},
			});

			return { mediaId, mxcUri };
		} catch (err) {
			logger.error({ msg: 'Error uploading file from app service', err });
			throw err;
		}
	}

	static async downloadAndStoreRemoteFile(mxcUri: string, matrixRoomId: string, metadata: IUploadDetails): Promise<string> {
		try {
			const parts = this.parseMXCUri(mxcUri);
			if (!parts) {
				logger.error({ mxcUri, msg: 'Invalid MXC URI format' });
				throw new Error('Invalid MXC URI');
			}

			const uploadAlreadyExists = await Uploads.findByFederationMediaIdAndServerName(parts.mediaId, parts.serverName);
			if (uploadAlreadyExists) {
				if (uploadAlreadyExists.federation?.encrypted) throw new Error('Cannot attach encrypted media to a clear message');
				// App-service uploads are stored before any room is known (empty rid/mrid);
				// backfill the association now that a message ties the file to a room.
				if (!uploadAlreadyExists.rid && metadata.rid) {
					await Uploads.setFederationRoomInfo(uploadAlreadyExists._id, metadata.rid, matrixRoomId);
				}
				return uploadAlreadyExists._id;
			}

			const buffer = await federationSDK.downloadFromRemoteServer(parts.serverName, parts.mediaId);
			if (!buffer) {
				throw new Error('Download from remote server returned null content.');
			}

			// TODO: Make uploadFile support Partial<IUpload> to avoid calling a DB update right after the upload to set the federation info
			const uploadedFile = await Upload.uploadFile({
				userId: metadata.userId || 'federation',
				buffer,
				details: {
					...metadata,
					size: buffer.length,
				},
			});

			await Uploads.setFederationInfo(uploadedFile._id, {
				mxcUri,
				mrid: matrixRoomId,
				serverName: parts.serverName,
				mediaId: parts.mediaId,
			});

			return uploadedFile._id;
		} catch (err) {
			logger.error({ msg: 'Error downloading and storing remote file', err });
			throw err;
		}
	}

	static async getLocalFileBuffer(file: IUpload): Promise<Buffer> {
		return Upload.getFileBuffer({ file });
	}
}

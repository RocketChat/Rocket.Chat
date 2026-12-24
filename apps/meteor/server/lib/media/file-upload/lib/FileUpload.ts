import { Buffer } from 'node:buffer';
import type { WriteStream } from 'node:fs';
import fs from 'node:fs';
import { unlink, rename, writeFile } from 'node:fs/promises';
import type * as http from 'node:http';
import type * as https from 'node:https';
import stream from 'node:stream';
import { finished } from 'node:stream/promises';
import URL from 'node:url';
import { isArrayBufferView } from 'node:util/types';

import { hashLoginToken } from '@rocket.chat/account-utils';
import { Apps, AppEvents } from '@rocket.chat/apps';
import { AppsEngineException } from '@rocket.chat/apps-engine/definition/exceptions';
import { ClientSafeError } from '@rocket.chat/core-services';
import { isE2EEUpload, isRoomNativeFederated, type IRoom, type IUpload, type IUser } from '@rocket.chat/core-typings';
import { Users, Avatars, UserDataFiles, Uploads, Settings, Subscriptions, Messages, Rooms } from '@rocket.chat/models';
import { streamToBuffer } from '@rocket.chat/tools';
import type { NextFunction } from 'connect';
import { parseCookie } from 'cookie';
import filesize from 'filesize';
import type { ClientSession, OptionalId } from 'mongodb';
import sharp from 'sharp';
import type { WritableStreamBuffer } from 'stream-buffers';
import streamBuffers from 'stream-buffers';

import { mime } from '../../../../../lib/mimeTypes';
import { isRenderableImageType } from '../../../../../lib/renderableImageTypes';
import { MultipartUploadHandler } from '../../../../api/lib/MultipartUploadHandler';
import { settings } from '../../../../settings';
import { UploadFS } from '../../../../ufs';
import { ufsComplete } from '../../../../ufs/ufs-methods';
import type { Store, StoreOptions } from '../../../../ufs/ufs-store';
import { canAccessRoomAsync, canAccessRoomIdAsync } from '../../../authorization/canAccessRoom';
import { i18n } from '../../../i18n';
import { SystemLogger } from '../../../logger/system';
import { roomCoordinator } from '../../../rooms/roomCoordinator';
import { getURL } from '../../../utils/getURL';
import { validateAndDecodeJWT, generateJWT } from '../../../utils/lib/JWTHelper';
import { fileUploadIsValidContentType } from '../../../utils/restrictions';
import { isMatrixMediaUpload } from './matrixMedia';

// Caps GIF frames decoded per thumbnail; limitInputPixels doesn't bound frame count.
const MAX_ANIMATED_THUMBNAIL_PAGES = 100;

let maxFileSize = 0;

settings.watch('FileUpload_MaxFileSize', async (value: string) => {
	try {
		maxFileSize = parseInt(value);
	} catch (e) {
		maxFileSize = (await Settings.findOneById('FileUpload_MaxFileSize'))?.packageValue as number;
	}
});

const handlers: Record<string, FileUploadClass> = {};

const defaults: Record<string, () => Partial<StoreOptions>> = {
	Uploads() {
		return {
			collection: Uploads,
			filter: new UploadFS.Filter({
				onCheck: FileUpload.validateFileUpload,
			}),
			getPath(file: IUpload) {
				return `${settings.get<string>('uniqueID')}/uploads/${file.rid}/${file.userId}/${file._id}`;
			},
			onValidate: FileUpload.uploadsOnValidate,
		};
	},

	Avatars() {
		return {
			collection: Avatars,
			filter: new UploadFS.Filter({
				onCheck: FileUpload.validateAvatarUpload,
			}),
			getPath(file: IUpload) {
				const avatarFile = (file.rid && `room-${file.rid}`) || (file.contactId && `contact-${file._id}`) || file.userId;
				return `${settings.get<string>('uniqueID')}/avatars/${avatarFile}`;
			},
			onValidate: FileUpload.avatarsOnValidate,
			onFinishUpload: FileUpload.avatarsOnFinishUpload,
		};
	},

	UserDataFiles() {
		return {
			collection: UserDataFiles,
			getPath(file: IUpload) {
				return `${settings.get<string>('uniqueID')}/uploads/userData/${file.userId}/${file._id}`;
			},
			onValidate: FileUpload.uploadsOnValidate,
		};
	},
};

async function triggerPreFileUploadEvent(file: IUpload, content?: Buffer | string) {
	try {
		await Apps.self?.triggerEvent(AppEvents.IPreFileUpload, { file, content });
	} catch (error: any) {
		if (error.name === AppsEngineException.name) {
			throw new ClientSafeError('error-app-prevented', error.message);
		}

		throw error;
	}
}

function validateMatrixUpload(file: IUpload, room: IRoom | null | undefined, user: IUser | undefined, content?: Buffer | string): boolean {
	if (room?.federation && !isRoomNativeFederated(room)) {
		throw new ClientSafeError('error-file-upload-disabled', 'Waiting for Matrix room provisioning');
	}
	if (!room?.federation?.encryption && file.federation?.encrypted !== true) return false;
	if (
		!room?.federation?.mrid ||
		room.federation.encryption?.algorithm !== 'm.megolm.v1.aes-sha2' ||
		!user ||
		!Buffer.isBuffer(content) ||
		content.length !== file.size ||
		!isMatrixMediaUpload(file, room.federation.mrid)
	) {
		throw new ClientSafeError('error-file-upload-disabled', 'Encrypted Matrix rooms require a device media upload');
	}
	return true;
}

export const FileUpload = {
	handlers,

	getPath(path = '') {
		return `/file-upload/${path}`;
	},

	configureUploadsStore(store: string, name: string, options: any) {
		const type = name.split(':').pop();
		if (!type || !(type in FileUpload.defaults)) {
			throw new Error('Store type undefined');
		}
		const stores = UploadFS.getStores();
		delete stores[name];

		return new UploadFS.store[store](
			Object.assign(
				{
					name,
				},
				options,
				FileUpload.defaults[type](),
			),
		);
	},

	async validateFileUpload(file: IUpload, content?: Buffer | string) {
		const isFederationUpload = Boolean(file.federation?.mxcUri);

		if (!isFederationUpload && typeof file.rid !== 'string') {
			return false;
		}

		// livechat users can upload files but they don't have an userId
		const user = file.userId ? ((await Users.findOneById(file.userId)) ?? undefined) : undefined;

		const room = file.rid ? await Rooms.findOneById(file.rid) : undefined;
		const matrixMedia = validateMatrixUpload(file, room, user, content);
		if (!isFederationUpload && !room) {
			return false;
		}
		const directMessageAllowed = settings.get('FileUpload_Enabled_Direct');
		const fileUploadAllowed = settings.get('FileUpload_Enabled');
		if ((!isFederationUpload || matrixMedia) && room && user?.type !== 'app' && (await canAccessRoomAsync(room, user, file)) !== true) {
			return false;
		}
		const language = user?.language || 'en';
		if (!fileUploadAllowed) {
			const reason = i18n.t('FileUpload_Disabled', { lng: language });
			throw new ClientSafeError('error-file-upload-disabled', reason);
		}

		if (room && !directMessageAllowed && room.t === 'd') {
			const reason = i18n.t('File_not_allowed_direct_messages', { lng: language });
			throw new ClientSafeError('error-direct-message-file-upload-not-allowed', reason);
		}

		// -1 maxFileSize means there is no limit
		if (maxFileSize > -1 && (file.size || 0) > maxFileSize) {
			const reason = i18n.t('File_exceeds_allowed_size_of_bytes', {
				size: filesize(maxFileSize),
				lng: language,
			});
			throw new ClientSafeError('error-file-too-large', reason);
		}

		const encrypted = matrixMedia || isE2EEUpload(file);
		if (!settings.get('E2E_Enable_Encrypt_Files') && encrypted) {
			const reason = i18n.t('Encrypted_file_not_allowed', { lng: language });
			throw new ClientSafeError('error-invalid-file-type', reason);
		}

		// E2EE files should be of type application/octet-stream. no information about them should be disclosed on upload if they are encrypted
		if (encrypted) {
			file.type = 'application/octet-stream';
		}

		// E2EE files are of type application/octet-stream, which is whitelisted for E2EE files
		if (!fileUploadIsValidContentType(file?.type, encrypted ? 'application/octet-stream' : undefined)) {
			const reason = i18n.t('File_type_is_not_accepted', { lng: language });
			throw new ClientSafeError('error-invalid-file-type', reason);
		}

		// App IPreFileUpload event hook
		await triggerPreFileUploadEvent(file, content);

		return true;
	},

	async validateAvatarUpload(file: IUpload) {
		if (typeof file.rid !== 'string' && typeof file.userId !== 'string') {
			return false;
		}

		const user = file.uid ? await Users.findOne(file.uid, { projection: { language: 1 } }) : null;
		const language = user?.language || 'en';

		// accept only images the browser can display as an avatar
		if (!isRenderableImageType(file.type)) {
			const reason = i18n.t('File_type_is_not_accepted', { lng: language });
			throw new ClientSafeError('error-invalid-file-type', reason);
		}

		// -1 maxFileSize means there is no limit
		if (maxFileSize > -1 && (file.size || 0) > maxFileSize) {
			const reason = i18n.t('File_exceeds_allowed_size_of_bytes', {
				size: filesize(maxFileSize),
				lng: language,
			});
			throw new ClientSafeError('error-file-too-large', reason);
		}

		return true;
	},

	defaults,

	async avatarsOnValidate(this: Store, file: IUpload, options?: { session?: ClientSession }) {
		if (settings.get('Accounts_AvatarResize') !== true) {
			return;
		}

		const tempFilePath = UploadFS.getTempFilePath(file._id);

		const height = settings.get<number>('Accounts_AvatarSize');
		const width = height;

		const s = sharp(tempFilePath);
		if (settings.get('FileUpload_RotateImages') === true) {
			s.rotate();
		}

		const metadata = await s.metadata();
		// if (!metadata) {
		// 	metadata = {};
		// }

		const { data, info } = await s
			.resize({
				width,
				height,
				fit: metadata.hasAlpha ? sharp.fit.contain : sharp.fit.cover,
				background: { r: 255, g: 255, b: 255, alpha: metadata.hasAlpha ? 0 : 1 },
			})
			// Use buffer to get the result in memory then replace the existing file
			// There is no option to override a file using this library
			//
			// BY THE SHARP DOCUMENTATION:
			// toBuffer: Write output to a Buffer. JPEG, PNG, WebP, TIFF and RAW output are supported.
			// By default, the format will match the input image, except GIF and SVG input which become PNG output.
			.toBuffer({ resolveWithObject: true });

		try {
			await writeFile(tempFilePath, data);
		} catch (err: any) {
			SystemLogger.error({ err });
		}

		await this.getCollection().updateOne(
			{ _id: file._id },
			{
				$set: {
					size: info.size,
					...(['gif', 'svg'].includes(metadata.format || '') ? { type: 'image/png' } : {}),
				},
			},
			options,
		);
	},

	async resizeImagePreview(fileParam: Pick<IUpload, '_id'>) {
		let file = await Uploads.findOneById(fileParam._id);
		if (!file) {
			return;
		}
		file = FileUpload.addExtensionTo(file);
		const image = await FileUpload.getStore('Uploads')._store.getReadStream(file._id, file);

		const transformer = sharp().resize({ width: 32, height: 32, fit: 'inside' }).jpeg().blur();
		const result = transformer.toBuffer().then((out) => out.toString('base64'));
		image.pipe(transformer);
		return result;
	},

	async extractMetadata(file: IUpload) {
		return sharp(await FileUpload.getBuffer(file)).metadata();
	},

	async createImageThumbnail(fileParam: Pick<IUpload, '_id' | 'identify'>) {
		if (!settings.get('Message_Attachments_Thumbnails_Enabled')) {
			return;
		}

		const width = settings.get<number>('Message_Attachments_Thumbnails_Width');
		const height = settings.get<number>('Message_Attachments_Thumbnails_Height');

		if (fileParam.identify?.size && fileParam.identify.size.height < height && fileParam.identify?.size.width < width) {
			return;
		}

		let file = await Uploads.findOneById(fileParam._id);
		if (!file) {
			return;
		}

		file = FileUpload.addExtensionTo(file);
		const store = FileUpload.getStore('Uploads');
		const image = await store._store.getReadStream(file._id, file);

		let transformer = (
			file.type === 'image/gif' ? sharp({ pages: Math.min(file.identify?.pages ?? 1, MAX_ANIMATED_THUMBNAIL_PAGES) }) : sharp()
		).resize({ width, height, fit: 'inside' });

		if (file.type === 'image/svg+xml') {
			transformer = transformer.png();
		}
		// pageHeight is the per-frame height; info.height is the full stacked height for animated input.
		const result = transformer.toBuffer({ resolveWithObject: true }).then(({ data, info: { width, height, pageHeight, format } }) => ({
			data,
			width,
			height: pageHeight ?? height,
			thumbFileType: (mime.lookup(format) as string) || '',
			thumbFileName: file?.name as string,
			originalFileId: file?._id,
		}));
		image.pipe(transformer);

		return result;
	},

	async uploadImageThumbnail(
		{ thumbFileName, thumbFileType, originalFileId }: { thumbFileName: string; thumbFileType: string; originalFileId: string },
		buffer: Buffer,
		rid: string,
		userId: string,
	) {
		const store = FileUpload.getStore('Uploads');
		const details = {
			name: `thumb-${thumbFileName}`,
			size: buffer.length,
			type: thumbFileType,
			originalFileId,
			typeGroup: 'thumb',
			uploadedAt: new Date(),
			_updatedAt: new Date(),
			rid,
			userId,
		};

		return store.insert(details, buffer);
	},

	async uploadsOnValidate(this: Store, file: IUpload, options?: { session?: ClientSession }) {
		if (!file.type || !/^image\/((x-windows-)?bmp|p?jpeg|png|gif|webp)$/.test(file.type)) {
			return;
		}

		const tmpFile = UploadFS.getTempFilePath(file._id);

		const s = sharp(tmpFile);
		const metadata = await s.metadata();

		const rotated = typeof metadata.orientation !== 'undefined' && metadata.orientation !== 1;
		const width = rotated ? metadata.height : metadata.width;
		const height = rotated ? metadata.width : metadata.height;

		const identify = {
			format: metadata.format,
			size:
				width != null && height != null
					? {
							width,
							height,
						}
					: undefined,
			pages: metadata.pages,
		};

		const shouldRotate = settings.get<boolean>('FileUpload_RotateImages');
		const shouldStripExif = settings.get('Message_Attachments_Strip_Exif') === true;

		let size = file.size || 0;

		const reorientation = async () => {
			// sharp rotates AND removes metadata
			const transform = s.rotate();

			if (!shouldStripExif) {
				transform.withMetadata();
			}

			const result = await transform.toFile(`${tmpFile}.sharp`);

			size = result.size;

			await unlink(tmpFile);

			await rename(`${tmpFile}.sharp`, tmpFile);
		};

		if (rotated && shouldRotate) {
			// If there is EXIF orientation and the setting is enabled, rotate the image (which removes metadata)
			await reorientation();
		} else if (shouldStripExif) {
			// If there is no EXIF orientation but the setting is enabled, still strip any metadata
			size = await MultipartUploadHandler.stripExifFromFile(tmpFile);
		}

		await this.getCollection().updateOne(
			{ _id: file._id },
			{
				$set: { size, identify },
			},
			options,
		);
	},

	async avatarsOnFinishUpload(file: IUpload) {
		if (file.rid || file.contactId) {
			return;
		}

		if (!file.userId) {
			throw new ClientSafeError('error-not-allowed', 'Change avatar is not allowed');
		}

		// update file record to match user's username
		const user = await Users.findOneById(file.userId);
		if (!user?.username) {
			throw new ClientSafeError('error-not-allowed', 'Change avatar is not allowed');
		}
		const oldAvatar = await Avatars.findOneByName(user.username);
		if (oldAvatar) {
			await Avatars.deleteFile(oldAvatar._id);
		}
		await Avatars.updateFileNameById(file._id, user.username);
	},

	async getRequestUserId({ headers = {}, url }: http.IncomingMessage): Promise<string | undefined> {
		if (!url) {
			return undefined;
		}

		const { query } = URL.parse(url, true);

		let { rc_uid, rc_token } = query as Record<string, string | undefined>;

		if (!rc_uid && headers.cookie) {
			({ rc_uid, rc_token } = parseCookie(headers.cookie));
		}

		const uid = rc_uid || (headers['x-user-id'] as string);
		const authToken = rc_token || (headers['x-auth-token'] as string);

		if (!uid || !authToken) {
			return undefined;
		}

		const user = await Users.findOneByIdAndLoginToken(uid, hashLoginToken(authToken), { projection: { _id: 1 } });
		return user?._id;
	},

	async requestCanAccessFiles({ headers = {}, url }: http.IncomingMessage, file?: IUpload) {
		if (file?.federation?.encrypted) return false;
		if (!url || !settings.get('FileUpload_ProtectFiles')) {
			return true;
		}

		const { query } = URL.parse(url, true);

		let { rc_uid, rc_token, rc_rid, rc_room_type } = query as Record<string, string | undefined>;
		const { token } = query;

		if (!rc_uid && headers.cookie) {
			({ rc_uid, rc_token, rc_rid, rc_room_type } = parseCookie(headers.cookie));
		}

		const isAuthorizedByRoom = async () =>
			rc_room_type &&
			roomCoordinator
				.getRoomDirectives(rc_room_type)
				.canAccessUploadedFile({ rc_uid: rc_uid || '', rc_rid: rc_rid || '', rc_token: rc_token || '' }, file);

		const isAuthorizedByJWT: () => boolean = () => {
			if (!token || typeof token !== 'string' || !settings.get('FileUpload_Enable_json_web_token_for_files')) {
				return false;
			}

			if (!settings.get('FileUpload_json_web_token_secret_for_files')) {
				SystemLogger.error('FileUpload_json_web_token_secret_for_files is not configured. Cannot validate JWT for file access.');
				return false;
			}

			const payload = validateAndDecodeJWT(token, settings.get('FileUpload_json_web_token_secret_for_files'));

			if (!payload) {
				return false;
			}

			const { fileId, rid } = payload as { fileId: string; rid: string };

			if (!fileId || !rid) {
				return false;
			}

			if (fileId !== file?._id || rid !== file?.rid) {
				return false;
			}

			return true;
		};

		if (isAuthorizedByJWT() || (await isAuthorizedByRoom())) {
			return true;
		}

		const uid = rc_uid || (headers['x-user-id'] as string);
		const authToken = rc_token || (headers['x-auth-token'] as string);

		const user = uid && authToken && (await Users.findOneByIdAndLoginToken(uid, hashLoginToken(authToken), { projection: { _id: 1 } }));

		if (!user) {
			return false;
		}

		if (!file?.rid) {
			return true;
		}

		const fileUploadRestrictedToMembers = settings.get<boolean>('FileUpload_Restrict_to_room_members');
		const fileUploadRestrictToUsersWhoCanAccessRoom = settings.get<boolean>('FileUpload_Restrict_to_users_who_can_access_room');

		if (!fileUploadRestrictToUsersWhoCanAccessRoom && !fileUploadRestrictedToMembers) {
			return true;
		}

		if (fileUploadRestrictedToMembers && !fileUploadRestrictToUsersWhoCanAccessRoom) {
			const sub = await Subscriptions.findOneByRoomIdAndUserId(file.rid, user._id, { projection: { _id: 1 } });
			return !!sub;
		}

		if (fileUploadRestrictToUsersWhoCanAccessRoom && !fileUploadRestrictedToMembers) {
			return canAccessRoomIdAsync(file.rid, user._id);
		}

		return false;
	},

	addExtensionTo(file: IUpload) {
		if (mime.lookup(file.name || '') === file.type) {
			return file;
		}

		// This file type can be pretty much anything, so it's better if we don't mess with the file extension
		if (file.type !== 'application/octet-stream') {
			const ext = mime.extension(file.type || '');
			if (ext && new RegExp(`\\.${ext}$`, 'i').test(file.name || '') === false) {
				file.name = `${file.name}.${ext}`;
			}
		}

		return file;
	},

	getStore(modelName: string) {
		const storageType = settings.get<string>('FileUpload_Storage_Type');
		const handlerName = `${storageType}:${modelName}`;

		return this.getStoreByName(handlerName);
	},

	getStoreByName(handlerName?: string) {
		if (!handlerName) {
			SystemLogger.error({
				msg: 'Empty Upload handler does not exists',
			});
			throw new Error(`Empty Upload handler does not exists`);
		}

		if (this.handlers[handlerName] == null) {
			SystemLogger.error({
				msg: 'Upload handler does not exists',
				handlerName,
			});
		}
		return this.handlers[handlerName];
	},

	get(file: IUpload, req: http.IncomingMessage, res: http.ServerResponse, next: NextFunction) {
		const store = this.getStoreByName(file.store);
		if (store?.get) {
			return store.get(file, req, res, next);
		}
		res.writeHead(404);
		res.end();
	},

	async getBuffer(file: IUpload): Promise<Buffer> {
		const store = this.getStoreByName(file.store);

		if (!store?.get) {
			throw new Error('Store is invalid');
		}

		const buffer = new streamBuffers.WritableStreamBuffer({
			initialSize: file.size,
		});

		return new Promise<Buffer>((resolve, reject) => {
			buffer.on('error', reject);
			buffer.on('finish', () => {
				const contents = buffer.getContents();
				if (contents === false) {
					return reject(new Error('Failed to get file contents'));
				}
				resolve(contents);
			});

			void store.copy?.(file, buffer);
		});
	},

	async copy(file: IUpload, targetFile: string) {
		const store = this.getStoreByName(file.store);
		const out = fs.createWriteStream(targetFile);

		file = FileUpload.addExtensionTo(file);

		if (store.copy) {
			await store.copy(file, out);
			return true;
		}

		return false;
	},

	redirectToFile(fileUrl: string, _req: http.IncomingMessage, res: http.ServerResponse) {
		res.removeHeader('Content-Length');
		res.removeHeader('Cache-Control');
		res.setHeader('Location', fileUrl);
		res.writeHead(302);
		res.end();
	},

	respondWithRedirectUrlInfo(
		redirectUrl: string | false,
		file: IUpload,
		_req: http.IncomingMessage,
		res: http.ServerResponse,
		expiresInSeconds?: number | null,
	) {
		res.setHeader('Content-Type', 'application/json');
		res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
		res.writeHead(200);
		res.end(
			JSON.stringify({
				redirectUrl,
				name: file.name,
				type: file.type,
				size: file.size,
				...(expiresInSeconds && { expires: new Date(Date.now() + expiresInSeconds * 1000).toISOString() }),
			}),
		);
	},

	proxyFile(
		fileName: string,
		fileUrl: string,
		forceDownload: boolean,
		request: typeof http | typeof https,
		req: http.IncomingMessage,
		res: http.ServerResponse,
	) {
		res.setHeader('Content-Disposition', `${forceDownload ? 'attachment' : 'inline'}; filename="${encodeURI(fileName)}"`);

		const { range, 'if-range': ifRange } = req.headers;
		const headers: http.OutgoingHttpHeaders = { ...(range && { range }), ...(typeof ifRange === 'string' && { 'if-range': ifRange }) };

		const storageRequest = request.get(fileUrl, { headers }, (fileRes) => {
			if (res.destroyed) {
				fileRes.destroy();
				return;
			}

			const { statusCode = 500 } = fileRes;

			if (statusCode === 416) {
				fileRes.resume();
				if (fileRes.headers['content-range']) {
					res.setHeader('content-range', fileRes.headers['content-range']);
				}
				res.writeHead(416);
				res.end();
				return;
			}

			if (statusCode !== 200 && statusCode !== 206) {
				fileRes.resume();
				res.setHeader('x-rc-proxyfile-status', String(statusCode));
				res.setHeader('content-length', 0);
				res.writeHead(500);
				res.end();
				return;
			}

			const headersToProxy = [
				'accept-ranges',
				'age',
				'cache-control',
				'content-length',
				'content-range',
				'content-type',
				'date',
				'etag',
				'expired',
				'last-modified',
			];

			headersToProxy.forEach((header) => {
				if (fileRes.headers[header]) {
					res.setHeader(header, String(fileRes.headers[header]));
				}
			});

			res.statusCode = statusCode;
			stream.pipeline(fileRes, res, () => undefined);
		});

		storageRequest.on('error', (err) => {
			if (res.destroyed) {
				return;
			}

			SystemLogger.error({ msg: 'Error proxying a file from the storage', err });

			if (res.headersSent) {
				res.destroy();
				return;
			}

			res.setHeader('content-length', 0);
			res.writeHead(500);
			res.end();
		});

		res.once('close', () => {
			if (!res.writableFinished) {
				storageRequest.destroy();
			}
		});
	},

	generateJWTToFileUrls({ rid, userId, fileId }: { rid: string; userId: string; fileId: string }) {
		if (
			!settings.get('FileUpload_ProtectFiles') ||
			!settings.get('FileUpload_Enable_json_web_token_for_files') ||
			!settings.get('FileUpload_json_web_token_secret_for_files')
		) {
			return;
		}
		return generateJWT(
			{
				rid,
				userId,
				fileId,
			},
			settings.get('FileUpload_json_web_token_secret_for_files'),
		);
	},

	async removeFilesByRoomId(rid: string) {
		if (typeof rid !== 'string' || rid.trim().length === 0) {
			return;
		}
		const cursor = Messages.find(
			{
				rid,
				$or: [{ 'file._id': { $exists: true } }, { 'files._id': { $exists: true } }],
			},
			{
				projection: {
					'file._id': 1,
					'files._id': 1,
				},
			},
		);

		for await (const document of cursor) {
			const fileIds = new Set([document.file, ...(document.files ?? [])].flatMap((file) => file?._id ?? []));
			await Promise.all([...fileIds].map((fileId) => FileUpload.getStore('Uploads').deleteById(fileId)));
		}
		for await (const { _id } of Uploads.findMatrixMediaByRoomId(rid)) {
			await FileUpload.getStore('Uploads').deleteById(_id);
		}
	},
};

type FileUploadClassOptions = {
	name: string;
	model?: typeof Avatars | typeof Uploads | typeof UserDataFiles;
	store?: Store;
	get: (file: IUpload, req: http.IncomingMessage, res: http.ServerResponse, next: NextFunction) => Promise<void>;
	insert?: () => Promise<IUpload>;
	getStore?: () => Store;
	copy?: (file: IUpload, out: WriteStream | WritableStreamBuffer) => Promise<void>;
};

export class FileUploadClass {
	public name: FileUploadClassOptions['name'];

	public model: typeof Avatars | typeof Uploads | typeof UserDataFiles;

	public _store: Store;

	public get: FileUploadClassOptions['get'];

	public copy: FileUploadClassOptions['copy'];

	constructor({ name, model, store, get, insert, getStore, copy }: FileUploadClassOptions) {
		this.name = name;
		this.model = model || this.getModelFromName();
		this._store = store || UploadFS.getStore(name);
		this.get = get;
		this.copy = copy;

		if (insert) {
			this.insert = insert;
		}

		if (getStore) {
			this.getStore = getStore;
		}

		FileUpload.handlers[name] = this;
	}

	getStore() {
		return this._store;
	}

	get store() {
		return this.getStore();
	}

	set store(store) {
		this._store = store;
	}

	getModelFromName(): typeof this.model {
		const modelsAvailable: Record<string, typeof this.model> = {
			Avatars,
			Uploads,
			UserDataFiles,
		};
		const modelName = this.name.split(':')[1];
		if (!modelsAvailable[modelName]) {
			throw new Error('Invalid Model for FileUpload');
		}
		return modelsAvailable[modelName];
	}

	async delete(fileId: string, options?: { session?: ClientSession }) {
		// TODO: Remove this method
		if (this.store?.delete) {
			await this.store.delete(fileId, { session: options?.session });
		}

		return this.model.deleteFile(fileId, { session: options?.session });
	}

	async deleteById(fileId: string) {
		const file = await this.model.findOneById(fileId);

		if (!file) {
			return;
		}

		const store = FileUpload.getStoreByName(file.store);

		return store.delete(file._id);
	}

	async deleteByName(fileName: string, options?: { session?: ClientSession }) {
		const file = await this.model.findOneByName(fileName, { session: options?.session });

		if (!file) {
			return;
		}

		const store = FileUpload.getStoreByName(file.store);

		return store.delete(file._id);
	}

	async deleteByRoomId(rid: string) {
		const file = await this.model.findOneByRoomId(rid);

		if (!file) {
			return;
		}

		const store = FileUpload.getStoreByName(file.store);

		return store.delete(file._id);
	}

	private async _validateFile(
		fileData: Omit<OptionalId<IUpload>, '_updatedAt'>,
		content: stream.Readable | Buffer | string,
	): Promise<stream.Readable | Buffer | string> {
		const filter = this.store.getFilter();
		if (!filter?.check) {
			return content;
		}

		if (content instanceof stream.Readable) {
			// Currently, only the Slack Adapter passes a stream.Readable here
			// We can't use _streamToTmpFile at this stage since the file hasn't been validated yet,
			// and for security reasons we must not write it to disk before validation
			content = await streamToBuffer(content);
		} else if (content instanceof Uint8Array && !(content instanceof Buffer)) {
			// Services compat - create a view into the underlying ArrayBuffer without copying the data
			content = Buffer.from(content.buffer, content.byteOffset, content.byteLength);
		}

		await filter.check(fileData, content);
		return content;
	}

	async _doInsert(
		fileData: Omit<OptionalId<IUpload>, '_updatedAt'>,
		content: stream.Readable | Buffer | string,
		options?: { session?: ClientSession },
	): Promise<IUpload> {
		const fileId = await this.store.create(fileData, { session: options?.session });
		const tmpFile = UploadFS.getTempFilePath(fileId);

		if (typeof content === 'string') {
			await fs.promises.rename(content, tmpFile);
		} else if (isArrayBufferView(content)) {
			await fs.promises.writeFile(tmpFile, content);
		} else if (content instanceof stream.Readable) {
			await finished(content.pipe(fs.createWriteStream(tmpFile)), { cleanup: true });
		} else {
			throw new Error('Invalid file type');
		}

		const file = await ufsComplete(fileId, this.name, { session: options?.session });

		// `/ufs` used to serve every store generically; it was replaced by per-store routes.
		// Persist the store-aware public path/url so anything reading `IUpload.url`/`.path`
		// (apps, integrations, …) keeps getting a link that resolves.
		const path = this.getPublicPath(file);
		if (path) {
			const url = getURL(path, { cdn: false, full: true });
			await this.model.updateOne({ _id: file._id }, { $set: { path, url } }, { session: options?.session });
			file.path = path;
			file.url = url;
		}

		return file;
	}

	// The modern route depends on which store the file lives in (the old `/ufs` path served all of them).
	private getPublicPath(file: IUpload): string | undefined {
		if (this.model === Uploads) {
			return FileUpload.getPath(`${file._id}/${encodeURIComponent(file.name || '')}`);
		}
		if (this.model === UserDataFiles) {
			return `/data-export/${file._id}`;
		}
		if (this.model === Avatars) {
			if (file.rid) {
				return `/avatar/room/${file.rid}`;
			}
			if (file.userId) {
				return `/avatar/uid/${file.userId}`;
			}
		}
		return undefined;
	}

	async insert(
		fileData: Omit<OptionalId<IUpload>, '_updatedAt'>,
		streamOrBuffer: stream.Readable | Buffer | string,
		options?: { session?: ClientSession },
	): Promise<IUpload> {
		streamOrBuffer = await this._validateFile(fileData, streamOrBuffer);
		return this._doInsert(fileData, streamOrBuffer, options);
	}
}

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import zlib from 'node:zlib';

import type { Credentials } from '@rocket.chat/api-client';
import type { IRoom, ISetting, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import { GridFSBucket } from 'mongodb';
import type { Response as AgentResponse } from 'superagent';

import { api, apiUrl, credentials, getCredentials, request } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import { uploadFileToRC } from '../../data/file.helper';
import { imgURL } from '../../data/interactions';
import { getSettingValueById, updateSetting } from '../../data/permissions.helper';
import { createRoom, deleteRoom } from '../../data/rooms.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';

const FALLBACK_LAST_MODIFIED = 'Thu, 01 Jan 2015 00:00:00 GMT';
const IE10 = 'Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1; Trident/6.0)';
const wavPath = './tests/mocks/files/audio_mock.wav';

const authQuery = () => ({ rc_uid: credentials['X-User-Id'], rc_token: credentials['X-Auth-Token'] });
const authCookie = () => `rc_uid=${credentials['X-User-Id']}; rc_token=${credentials['X-Auth-Token']}`;

const expectUnsupportedBrowserPage = (res: { status: number; headers: Record<string, string>; text: string }) => {
	expect(res.status).to.equal(200);
	expect(res.headers['content-type']).to.equal('text/html; charset=utf-8');
	expect(res.text).to.include('Browser not supported');
};

const asText = (res: AgentResponse, callback: (err: Error | null, body: string) => void) => {
	let text = '';
	res.on('data', (chunk) => {
		text += chunk;
	});
	res.on('end', () => callback(null, text));
};

const expectClientPage = (res: { status: number; headers: Record<string, string>; text: string }) => {
	expect(res.status).to.equal(200);
	expect(res.headers['content-type']).to.equal('text/html; charset=utf-8');
	expect(res.text).to.match(/^<!DOCTYPE html>/);
};

describe('[HTTP routes outside the REST API]', () => {
	before((_t, done) => getCredentials(done));

	describe('avatars', () => {
		let userWithAvatar: TestUser<IUser>;
		let userWithoutAvatar: TestUser<IUser>;
		let roomWithAvatar: IRoom;
		let roomWithoutAvatar: IRoom;
		let blockUnauthenticatedAccess: ISetting['value'];

		before(async () => {
			blockUnauthenticatedAccess = await getSettingValueById('Accounts_AvatarBlockUnauthenticatedAccess');
			userWithAvatar = await createUser();
			userWithoutAvatar = await createUser();
			await request.post(api('users.setAvatar')).set(credentials).attach('image', imgURL).field({ userId: userWithAvatar._id }).expect(200);

			roomWithAvatar = (await createRoom({ type: 'c', name: `http-routes-avatar-${Date.now()}` })).body.channel;
			roomWithoutAvatar = (await createRoom({ type: 'c', name: `http-routes-no-avatar-${Date.now()}` })).body.channel;
			const roomAvatar = `data:image/png;base64,${fs.readFileSync(path.join(process.cwd(), imgURL)).toString('base64')}`;
			await request.post(api('rooms.saveRoomSettings')).set(credentials).send({ rid: roomWithAvatar._id, roomAvatar }).expect(200);
		});

		after(() =>
			Promise.all([
				deleteUser(userWithAvatar),
				deleteUser(userWithoutAvatar),
				deleteRoom({ type: 'c', roomId: roomWithAvatar._id }),
				deleteRoom({ type: 'c', roomId: roomWithoutAvatar._id }),
				updateSetting('Accounts_AvatarBlockUnauthenticatedAccess', blockUnauthenticatedAccess),
			]),
		);

		describe('with unauthenticated access allowed', () => {
			before(() => updateSetting('Accounts_AvatarBlockUnauthenticatedAccess', false));

			it('serves an uploaded user avatar with its file headers', async () => {
				const res = await request.get(`/avatar/${userWithAvatar.username}`).buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/png');
				expect(res.headers).to.have.property('content-security-policy', "default-src 'none'");
				expect(res.headers).to.have.property('cache-control', 'public, max-age=3600');
				expect(res.headers).to.have.property('content-disposition', 'inline');
				expect(res.headers).to.have.property('accept-ranges', 'bytes');
				expect(res.headers).to.have.property('last-modified');
			});

			it('answers 304 to an uploaded avatar requested with its Last-Modified date', async () => {
				const { headers } = await request.get(`/avatar/${userWithAvatar.username}`).buffer(true).expect(200);
				const res = await request.get(`/avatar/${userWithAvatar.username}`).set('If-Modified-Since', headers['last-modified']).expect(304);

				expect(res.headers).to.have.property('last-modified', headers['last-modified']);
			});

			it('takes the cache time from the cacheTime query parameter', async () => {
				const res = await request.get(`/avatar/${userWithAvatar.username}`).query({ cacheTime: 60 }).buffer(true).expect(200);

				expect(res.headers).to.have.property('cache-control', 'public, max-age=60');
			});

			it('serves the letters avatar of a user without an uploaded avatar, gzipped when accepted', async () => {
				const res = await request.get(`/avatar/${userWithoutAvatar.username}`).set('Accept-Encoding', 'gzip').buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/svg+xml');
				expect(res.headers).to.have.property('content-encoding', 'gzip');
				expect(res.headers).to.have.property('vary', 'Accept-Encoding');
				expect(res.headers).to.have.property('last-modified', FALLBACK_LAST_MODIFIED);
				expect(res.headers).to.have.property('cache-control', 'public, max-age=3600');
				expect(res.headers).to.have.property('content-disposition', 'inline');
				expect(res.body.toString()).to.include('viewBox="0 0 200 200"');
			});

			it('does not compress the letters avatar for x-no-compression, identity or brotli-only requests', async () => {
				const noCompression = await request
					.get(`/avatar/${userWithoutAvatar.username}`)
					.set('Accept-Encoding', 'gzip')
					.set('x-no-compression', '1')
					.expect(200);
				const identity = await request.get(`/avatar/${userWithoutAvatar.username}`).set('Accept-Encoding', 'identity').expect(200);
				const brotliOnly = await request.get(`/avatar/${userWithoutAvatar.username}`).set('Accept-Encoding', 'br').expect(200);

				expect(noCompression.headers).to.not.have.property('content-encoding');
				expect(identity.headers).to.not.have.property('content-encoding');
				expect(brotliOnly.headers).to.not.have.property('content-encoding');
			});

			it('answers 304 to a letters avatar requested with the fallback date', async () => {
				await request.get(`/avatar/${userWithoutAvatar.username}`).set('If-Modified-Since', FALLBACK_LAST_MODIFIED).expect(304);
			});

			it('renders the letters avatar at the requested size, clamped to 16 and 1024', async () => {
				const sized = await request.get(`/avatar/${userWithoutAvatar.username}`).query({ size: 40 }).buffer(true).expect(200);
				const tooSmall = await request.get(`/avatar/${userWithoutAvatar.username}`).query({ size: 1 }).buffer(true).expect(200);
				const tooLarge = await request.get(`/avatar/${userWithoutAvatar.username}`).query({ size: 5000 }).buffer(true).expect(200);

				expect(sized.body.toString()).to.include('viewBox="0 0 40 40"');
				expect(tooSmall.body.toString()).to.include('viewBox="0 0 16 16"');
				expect(tooLarge.body.toString()).to.include('viewBox="0 0 1024 1024"');
			});

			it('converts the letters avatar to the requested format', async () => {
				const png = await request.get(`/avatar/${userWithoutAvatar.username}`).query({ format: 'png' }).buffer(true).expect(200);
				const jpeg = await request.get(`/avatar/${userWithoutAvatar.username}`).query({ format: 'jpeg' }).buffer(true).expect(200);
				const unknownFormat = await request.get(`/avatar/${userWithoutAvatar.username}`).query({ format: 'gif' }).expect(200);

				expect(png.headers).to.have.property('content-type', 'image/png');
				expect(jpeg.headers).to.have.property('content-type', 'image/jpeg');
				expect(unknownFormat.headers).to.have.property('content-type', 'image/svg+xml');
			});

			it('serves a letters avatar for a name starting with @, and for an unknown username', async () => {
				const atName = await request.get('/avatar/@someone').expect(200);
				const unknown = await request.get(`/avatar/unknown-${Date.now()}`).expect(200);

				expect(atName.headers).to.have.property('content-type', 'image/svg+xml');
				expect(unknown.headers).to.have.property('content-type', 'image/svg+xml');
			});

			it('decodes the username in the path', async () => {
				const res = await request
					.get(`/avatar/${encodeURIComponent(userWithAvatar.username).replace(/\./g, '%2E')}`)
					.buffer(true)
					.expect(200);

				expect(res.headers).to.have.property('content-type', 'image/png');
			});

			it('answers 404 to /avatar/ and /avatar without a username', async () => {
				await request.get('/avatar/').expect(404);
				await request.get('/avatar').expect(404);
			});

			it('serves user avatars by id', async () => {
				const withFile = await request.get(`/avatar/uid/${userWithAvatar._id}`).buffer(true).expect(200);
				const withoutFile = await request.get(`/avatar/uid/${userWithoutAvatar._id}`).expect(200);

				expect(withFile.headers).to.have.property('content-type', 'image/png');
				expect(withoutFile.headers).to.have.property('content-type', 'image/svg+xml');
				await request.get('/avatar/uid/unknown-id').expect(404);
				await request.get('/avatar/uid/').expect(404);
			});

			it('serves room avatars, with letters for a room without one and 404 for an unknown room', async () => {
				const withFile = await request.get(`/avatar/room/${roomWithAvatar._id}`).buffer(true).expect(200);
				const withoutFile = await request.get(`/avatar/room/${roomWithoutAvatar._id}`).expect(200);

				expect(withFile.headers).to.have.property('content-type', 'image/png');
				expect(withFile.headers).to.have.property('content-security-policy', "default-src 'none'");
				expect(withoutFile.headers).to.have.property('content-type', 'image/svg+xml');
				expect(withoutFile.headers).to.have.property('last-modified', FALLBACK_LAST_MODIFIED);
				await request.get('/avatar/room/unknown-id').expect(404);
			});

			it('answers 404 to an unknown contact avatar', async () => {
				await request.get('/avatar/contact/unknown-id').expect(404);
			});

			it('serves the parent room avatar for a discussion without its own', async () => {
				const discussion = await request
					.post(api('rooms.createDiscussion'))
					.set(credentials)
					.send({ prid: roomWithAvatar._id, t_name: `http-routes-discussion-${Date.now()}` })
					.expect(200);
				const res = await request.get(`/avatar/room/${discussion.body.discussion._id}`).buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/png');
				await deleteRoom({ type: 'p', roomId: discussion.body.discussion._id });
			});
		});

		describe('with unauthenticated access blocked', () => {
			before(() => updateSetting('Accounts_AvatarBlockUnauthenticatedAccess', true));

			it('serves the letters fallback instead of the uploaded avatar to an anonymous request', async () => {
				const res = await request.get(`/avatar/${userWithAvatar.username}`).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/svg+xml');
				expect(res.headers).to.not.have.property('cache-control');
				expect(res.headers).to.not.have.property('content-disposition');
			});

			it('serves the uploaded avatar to a request with credentials in the query or in cookies', async () => {
				const byQuery = await request.get(`/avatar/${userWithAvatar.username}`).query(authQuery()).buffer(true).expect(200);
				const byCookie = await request.get(`/avatar/${userWithAvatar.username}`).set('Cookie', authCookie()).buffer(true).expect(200);

				expect(byQuery.headers).to.have.property('content-type', 'image/png');
				expect(byCookie.headers).to.have.property('content-type', 'image/png');
			});

			it('does not accept the REST credential headers', async () => {
				const res = await request.get(`/avatar/${userWithAvatar.username}`).set(credentials).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/svg+xml');
			});

			it('serves the fallback to an anonymous request for /avatar/ and an unknown room', async () => {
				const empty = await request.get('/avatar/').expect(200);
				const unknownRoom = await request.get('/avatar/room/unknown-id').expect(200);

				expect(empty.headers).to.have.property('content-type', 'image/svg+xml');
				expect(unknownRoom.headers).to.have.property('content-type', 'image/svg+xml');
			});

			it('answers 404 to an anonymous request for an avatar by user id or for a contact avatar', async () => {
				await request.get(`/avatar/uid/${userWithAvatar._id}`).expect(404);
				await request.get(`/avatar/uid/${userWithAvatar._id}`).set(credentials).expect(404);
				await request.get('/avatar/contact/unknown-id').expect(404);
			});

			it('serves an avatar by user id to a request with credentials in the query', async () => {
				const res = await request.get(`/avatar/uid/${userWithAvatar._id}`).query(authQuery()).buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/png');
			});
		});

		describe('contact avatars', () => {
			const contactId = `http-routes-contact-${Date.now()}`;
			let otherUser: TestUser<IUser>;
			let otherUserCredentials: Credentials;

			before(async () => {
				otherUser = await createUser();
				otherUserCredentials = await login(otherUser.username, password);
				await withDatabase((db) =>
					db.collection('rocketchat_contacts').insertOne({
						_id: contactId as never,
						uid: credentials['X-User-Id'],
						source: 'local',
						displayName: 'Contact Person',
						emails: [],
						phones: [],
						_updatedAt: new Date(),
					}),
				);
			});

			after(() =>
				Promise.all([
					deleteUser(otherUser),
					withDatabase((db) => db.collection('rocketchat_contacts').deleteOne({ _id: contactId as never })),
				]),
			);

			it('serves the letters avatar of a contact to its owner, as a private response', async () => {
				const byCookie = await request.get(`/avatar/contact/${contactId}`).set('Cookie', authCookie()).buffer(true).expect(200);
				const byQuery = await request.get(`/avatar/contact/${contactId}`).query(authQuery()).buffer(true).expect(200);

				expect(byCookie.headers).to.have.property('content-type', 'image/svg+xml');
				expect(byCookie.headers).to.have.property('cache-control', 'private, max-age=3600');
				expect(byCookie.headers).to.have.property('content-disposition', 'inline');
				expect(byCookie.headers).to.have.property('last-modified', FALLBACK_LAST_MODIFIED);
				expect(byCookie.body.toString()).to.include('CP');
				expect(byQuery.headers).to.have.property('content-type', 'image/svg+xml');
			});

			it('answers 304 to the owner asking with the fallback date', async () => {
				await request
					.get(`/avatar/contact/${contactId}`)
					.set('Cookie', authCookie())
					.set('If-Modified-Since', FALLBACK_LAST_MODIFIED)
					.expect(304);
			});

			it('answers 404 to another user and to an anonymous request', async () => {
				await request
					.get(`/avatar/contact/${contactId}`)
					.set('Cookie', `rc_uid=${otherUserCredentials['X-User-Id']}; rc_token=${otherUserCredentials['X-Auth-Token']}`)
					.expect(404);
				await request.get(`/avatar/contact/${contactId}`).expect(404);
			});
		});

		describe('with an external avatar provider', () => {
			let providerUrl: ISetting['value'];
			let ssrfAllowlist: ISetting['value'];

			before(async () => {
				const { port } = new URL(apiUrl);
				providerUrl = await getSettingValueById('Accounts_AvatarExternalProviderUrl');
				ssrfAllowlist = await getSettingValueById('SSRF_Allowlist');
				await updateSetting('Accounts_AvatarBlockUnauthenticatedAccess', false);
				await updateSetting('SSRF_Allowlist', `127.0.0.1:${port}`);
				await updateSetting('Accounts_AvatarExternalProviderUrl', `http://127.0.0.1:${port}/images/logo/{username}`);
			});

			after(() =>
				Promise.all([updateSetting('Accounts_AvatarExternalProviderUrl', providerUrl), updateSetting('SSRF_Allowlist', ssrfAllowlist)]),
			);

			it('relays what the provider answers for the username in the path', async () => {
				const res = await request.get('/avatar/logo.png').buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/png');
			});

			it('relays the provider for an avatar by id, using the username of that user', async () => {
				const user = await createUser({ username: '1024x1024.png' });
				const res = await request.get(`/avatar/uid/${user._id}`).buffer(true).expect(200);
				await deleteUser(user);

				expect(res.headers).to.have.property('content-type', 'image/png');
			});

			it('answers 404 to an avatar by id of an unknown user', async () => {
				await request.get('/avatar/uid/unknown-id').expect(404);
			});
		});
	});

	describe('uploaded files', () => {
		let room: IRoom;
		let fileUrl: string;
		let fileName: string;
		let fileSize: number;
		let protectFiles: ISetting['value'];
		let outsider: TestUser<IUser>;
		let outsiderCredentials: Credentials;

		before(async () => {
			protectFiles = await getSettingValueById('FileUpload_ProtectFiles');
			outsider = await createUser({ joinDefaultChannels: false });
			outsiderCredentials = await login(outsider.username, password);
			room = (await createRoom({ type: 'c', name: `http-routes-upload-${Date.now()}` })).body.channel;
			const { message } = await uploadFileToRC(room._id, imgURL, 'http routes', { request, credentials });
			const file = message.files?.[0];
			fileName = file?.name ?? '';
			fileUrl = `/file-upload/${file?._id}/${encodeURIComponent(fileName)}`;
			fileSize = file?.size ?? 0;
		});

		after(() =>
			Promise.all([
				deleteRoom({ type: 'c', roomId: room._id }),
				deleteUser(outsider),
				updateSetting('FileUpload_ProtectFiles', protectFiles),
			]),
		);

		describe('with files protected', () => {
			before(() => updateSetting('FileUpload_ProtectFiles', true));

			it('answers 403 to an anonymous request', async () => {
				await request.get(fileUrl).expect(403);
			});

			it('serves the file to credentials in the query, in cookies or in the REST headers', async () => {
				const byQuery = await request.get(fileUrl).query(authQuery()).buffer(true).expect(200);
				const byCookie = await request.get(fileUrl).set('Cookie', authCookie()).buffer(true).expect(200);
				const byHeaders = await request.get(fileUrl).set(credentials).buffer(true).expect(200);

				for (const res of [byQuery, byCookie, byHeaders]) {
					expect(res.headers).to.have.property('content-type', 'image/png');
				}
			});

			it('refuses credentials in the query or in cookies of a user outside the room', async () => {
				await request.get(fileUrl).query({ rc_uid: outsider._id, rc_token: outsiderCredentials['X-Auth-Token'] }).expect(403);
				await request.get(fileUrl).set('Cookie', `rc_uid=${outsider._id}; rc_token=${outsiderCredentials['X-Auth-Token']}`).expect(403);
			});

			it('sends the file with its security, cache and download headers', async () => {
				const res = await request.get(fileUrl).set(credentials).set('Accept-Encoding', 'identity').buffer(true).expect(200);

				expect(res.headers).to.have.property('content-security-policy', "default-src 'none'");
				expect(res.headers).to.have.property('cache-control', 'max-age=31536000');
				expect(res.headers).to.have.property('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
				expect(res.headers).to.have.property('accept-ranges', 'bytes');
				expect(res.headers).to.have.property('last-modified');
				expect(res.headers).to.have.property('content-length', String(fileSize));
			});

			it('sends the file inline when asked to', async () => {
				const res = await request.get(fileUrl).set(credentials).query({ contentDisposition: 'inline' }).buffer(true).expect(200);

				expect(res.headers).to.have.property('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`);
			});

			it('answers a byte range with 206 and an unsatisfiable range with 416', async () => {
				const partial = await request.get(fileUrl).set(credentials).set('Range', 'bytes=0-9').buffer(true).expect(206);
				const unsatisfiable = await request
					.get(fileUrl)
					.set(credentials)
					.set('Range', `bytes=${fileSize + 10}-`)
					.expect(416);

				expect(partial.headers).to.have.property('content-range', `bytes 0-9/${fileSize}`);
				expect(partial.headers).to.have.property('content-length', '10');
				expect(unsatisfiable.headers).to.have.property('content-range', `bytes */${fileSize}`);
			});

			it('describes the file instead of sending it when asked for a redirect URL', async () => {
				const res = await request.get(fileUrl).set(credentials).query({ replyWithRedirectUrl: 'true' }).expect(200);

				expect(res.headers).to.have.property('content-type', 'application/json');
				expect(res.headers).to.have.property('cache-control', 'no-cache, no-store, must-revalidate');
				expect(res.body).to.deep.equal({ redirectUrl: false, name: fileName, type: 'image/png', size: fileSize });
			});

			it('answers 404 to an unknown file and to the bare path', async () => {
				await request.get('/file-upload/unknown-id/file.png').set(credentials).expect(404);
				await request.get('/file-upload/').set(credentials).expect(404);
			});
		});

		describe('with files not protected', () => {
			before(() => updateSetting('FileUpload_ProtectFiles', false));

			it('serves the file to an anonymous request', async () => {
				const res = await request.get(fileUrl).buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', 'image/png');
			});
		});
	});

	describe('data exports', () => {
		let enableDownload: ISetting['value'];

		before(async () => {
			enableDownload = await getSettingValueById('UserData_EnableDownload');
		});

		after(() => updateSetting('UserData_EnableDownload', enableDownload));

		it('answers 404 to an unknown export and to the bare path when downloads are enabled', async () => {
			await updateSetting('UserData_EnableDownload', true);

			await request.get('/data-export/unknown-id').set('Cookie', authCookie()).expect(404);
			await request.get('/data-export/').expect(404);
		});

		it('answers 403 to every request when downloads are disabled', async () => {
			await updateSetting('UserData_EnableDownload', false);

			await request.get('/data-export/unknown-id').expect(403);
			await request.get('/data-export/unknown-id').query(authQuery()).expect(403);
			await request.get('/data-export/unknown-id').set(credentials).expect(403);
		});

		describe('a finished export', () => {
			const fileId = `http-routes-export-${Date.now()}`;
			const content = Buffer.from('http routes export');
			let otherUser: TestUser<IUser>;
			let otherUserCredentials: Credentials;

			before(async () => {
				await updateSetting('UserData_EnableDownload', true);
				otherUser = await createUser();
				otherUserCredentials = await login(otherUser.username, password);
				await withDatabase(async (db) => {
					await new Promise((resolve, reject) => {
						new GridFSBucket(db, { bucketName: 'rocketchat_userDataFiles' })
							.openUploadStreamWithId(fileId as never, fileId)
							.on('finish', resolve)
							.on('error', reject)
							.end(content);
					});
					await db.collection('rocketchat_user_data_files').insertOne({
						_id: fileId as never,
						userId: credentials['X-User-Id'],
						name: 'export.zip',
						type: 'application/zip',
						size: content.length,
						store: 'GridFS:UserDataFiles',
						uploadedAt: new Date(),
						_updatedAt: new Date(),
					});
				});
			});

			after(() =>
				Promise.all([
					deleteUser(otherUser),
					withDatabase(async (db) => {
						await db.collection('rocketchat_user_data_files').deleteOne({ _id: fileId as never });
						await new GridFSBucket(db, { bucketName: 'rocketchat_userDataFiles' }).delete(fileId as never);
					}),
				]),
			);

			it('sends the export to its owner as an attachment', async () => {
				const res = await request
					.get(`/data-export/${fileId}`)
					.set('Cookie', authCookie())
					.set('Accept-Encoding', 'identity')
					.responseType('blob')
					.expect(200);

				expect(res.headers).to.have.property('content-type', 'application/zip');
				expect(res.headers).to.have.property('content-disposition', "attachment; filename*=UTF-8''export.zip");
				expect(res.headers).to.have.property('content-security-policy', "default-src 'none'");
				expect(res.headers).to.have.property('cache-control', 'max-age=31536000');
				expect(Buffer.compare(res.body, content)).to.equal(0);
			});

			it('accepts the owner credentials in the REST headers', async () => {
				await request.get(`/data-export/${fileId}`).set(credentials).responseType('blob').expect(200);
			});

			it('answers 403 to another user and to an anonymous request', async () => {
				await request.get(`/data-export/${fileId}`).set(otherUserCredentials).expect(403);
				await request.get(`/data-export/${fileId}`).expect(403);
			});
		});
	});

	describe('workspace assets', () => {
		before(() => request.post(api('assets.setAsset')).set(credentials).attach('asset', imgURL).field({ assetName: 'logo' }).expect(200));

		after(() => request.post(api('assets.unsetAsset')).set(credentials).send({ assetName: 'logo' }).expect(200));

		it('serves the default file of an asset that was never set', async () => {
			const res = await request.get('/assets/favicon.svg').set('Accept-Encoding', 'gzip').expect(200);

			expect(res.headers).to.have.property('content-type', 'image/svg+xml');
			expect(res.headers).to.have.property('content-encoding', 'gzip');
			expect(res.headers).to.have.property('cache-control', 'public, max-age=0');
			expect(res.headers).to.have.property('accept-ranges', 'bytes');
		});

		it('serves the default PNG of a PNG asset', async () => {
			const res = await request.get('/assets/favicon_192.png').buffer(true).expect(200);

			expect(res.headers).to.have.property('content-type', 'image/png');
		});

		it('serves an uploaded asset with its cache headers, and 304 for its Last-Modified date', async () => {
			const res = await request.get('/assets/logo.png').buffer(true).expect(200);

			expect(res.headers).to.have.property('content-type', 'image/png');
			expect(res.headers).to.have.property('cache-control', 'public, max-age=0');
			expect(res.headers).to.have.property('expires', '-1');
			expect(res.headers).to.have.property('last-modified');

			await request.get('/assets/logo.png').set('If-Modified-Since', res.headers['last-modified']).expect(304);
		});

		it('converts an uploaded asset to another allowed raster format', async () => {
			const res = await request.get('/assets/logo.jpg').buffer(true).expect(200);

			expect(res.headers).to.have.property('content-type', 'image/jpg');
		});

		it('answers 403 to an extension the asset does not allow', async () => {
			await request.get('/assets/favicon.png').expect(403);
			await request.get('/assets/favicon.svg/').expect(403);
		});

		it('answers 404 to an unknown asset and to the bare path', async () => {
			await request.get('/assets/nothing.png').expect(404);
			await request.get('/assets/').expect(404);
		});

		it('answers 405 to a POST for a default asset file', async () => {
			await request.post('/assets/favicon.svg').expect(405);
		});
	});

	describe('custom emoji and custom sounds', () => {
		const emojiName = `http-routes-emoji-${Date.now()}`;
		let emojiId: string;
		let soundId: string;

		before(async () => {
			await request.post(api('emoji-custom.create')).set(credentials).attach('emoji', imgURL).field({ name: emojiName }).expect(200);
			const emojis = await request.get(api('emoji-custom.list')).set(credentials).expect(200);
			emojiId = emojis.body.emojis.update.find((emoji: { name: string }) => emoji.name === emojiName)._id;
			const sound = await request
				.post(api('custom-sounds.create'))
				.set(credentials)
				.attach('sound', wavPath)
				.field('name', `http-routes-sound-${Date.now()}`)
				.expect(200);
			soundId = sound.body.sound._id;
		});

		after(() =>
			Promise.all([
				request.post(api('emoji-custom.delete')).set(credentials).send({ emojiId }),
				request.post(api('custom-sounds.delete')).set(credentials).send({ _id: soundId }),
			]),
		);

		it('serves a custom emoji to an anonymous request, and HEAD without a body', async () => {
			const res = await request.get(`/emoji-custom/${emojiName}.png`).buffer(true).expect(200);
			const head = await request.head(`/emoji-custom/${emojiName}.png`).expect(200);

			expect(res.headers).to.have.property('content-type', 'image/png');
			expect(head.headers).to.have.property('content-type', 'image/png');
		});

		it('serves a custom sound to an anonymous request with inline disposition', async () => {
			const res = await request.get(`/custom-sounds/${soundId}.wav`).buffer(true).expect(200);

			expect(res.headers).to.have.property('content-type', 'audio/wav');
			expect(res.headers).to.have.property('content-disposition', 'inline');
		});

		it('answers 404 to a custom sound path with a trailing slash', async () => {
			await request.get(`/custom-sounds/${soundId}.wav/`).expect(404);
		});
	});

	describe('translations', () => {
		it('serves a language file as JSON, gzipped when accepted', async () => {
			const res = await request.get('/i18n/en.json').set('Accept-Encoding', 'gzip').expect(200);

			expect(res.headers).to.have.property('content-type', 'application/json');
			expect(res.headers).to.have.property('content-encoding', 'gzip');
			expect(res.headers).to.have.property('vary', 'Accept-Encoding');
			expect(res.body).to.have.property('500', 'Internal server error');
		});

		it('serves a regional language file', async () => {
			const res = await request.get('/i18n/pt-BR.json').expect(200);

			expect(res.body).to.have.property('500', 'Erro interno do servidor');
		});

		it('answers HEAD without a body', async () => {
			const res = await request.head('/i18n/en.json').expect(200);

			expect(res.headers).to.have.property('content-type', 'application/json');
		});

		it('answers 400 to an unknown language, a path without .json, a traversal attempt and the bare path', async () => {
			await request.get('/i18n/xx.json').expect(400);
			await request.get('/i18n/en').expect(400);
			await request.get('/i18n/..%2Fen.json').expect(400);
			await request.get('/i18n/').expect(400);
		});
	});

	describe('robots.txt', () => {
		let robots: string;

		before(async () => {
			robots = String(await getSettingValueById('Robot_Instructions_File_Content'));
		});

		it('serves the Robot_Instructions_File_Content setting as plain text', async () => {
			const res = await request
				.get('/robots.txt')
				.buffer(true)
				.parse((r, cb) => {
					let data = '';
					r.on('data', (chunk) => {
						data += chunk;
					});
					r.on('end', () => cb(null, data));
				});

			expect(res.status).to.equal(200);
			expect(res.headers).to.have.property('content-type', 'text/plain; charset=UTF-8');
			expect(res.body).to.equal(robots);
		});

		it('serves the same content under /robots.txt/', async () => {
			await request.get('/robots.txt/anything').expect(200);
		});

		it('leaves a sibling path to the client page', async () => {
			expectClientPage(await request.get('/robots.txtx'));
		});
	});

	describe('file-decrypt', () => {
		it('answers 404 Not found under /file-decrypt/ and at the bare path', async () => {
			const res = await request.get('/file-decrypt/anything').expect(404);
			await request.get('/file-decrypt').expect(404);

			expect(res.text).to.equal('Not found');
			expect(res.headers).to.have.property('content-type', 'text/plain; charset=UTF-8');
		});
	});

	describe('rnnoise', () => {
		for (const [file, contentType] of [
			['rnnoise.wasm', 'application/wasm'],
			['rnnoise_simd.wasm', 'application/wasm'],
			['rnnoise-worklet.js', 'text/javascript'],
		]) {
			it(`serves ${file} with revalidation headers and 304 for its Last-Modified date`, async () => {
				const res = await request.get(`/video-conference/rnnoise/${file}`).buffer(true).expect(200);

				expect(res.headers).to.have.property('content-type', contentType);
				expect(res.headers).to.have.property('cache-control', 'no-cache');
				expect(res.headers).to.have.property('last-modified');

				await request.get(`/video-conference/rnnoise/${file}`).set('If-Modified-Since', res.headers['last-modified']).expect(304);
			});
		}

		it('answers HEAD with the headers only', async () => {
			const res = await request.head('/video-conference/rnnoise/rnnoise.wasm').expect(200);

			expect(res.headers).to.have.property('content-type', 'application/wasm');
		});

		it('answers 404 to other methods, other files, a trailing slash and the bare path', async () => {
			await request.post('/video-conference/rnnoise/rnnoise.wasm').expect(404);
			await request.options('/video-conference/rnnoise/rnnoise.wasm').expect(404);
			await request.get('/video-conference/rnnoise/package.json').expect(404);
			await request.get('/video-conference/rnnoise/rnnoise.wasm/').expect(404);
			await request.get('/video-conference/rnnoise').expect(404);
		});
	});

	describe('web client files', () => {
		const font = '/fonts/InterVariable.woff2';
		let chunk: string;

		before(async () => {
			const page = await request.get('/home').expect(200);
			const [entry] = page.text.match(/\/bundle\/[^"]+\.js/) ?? [];
			expect(entry, 'entry chunk in the page').to.be.a('string');
			chunk = entry as string;
		});

		it('serves a public file with its static headers', async () => {
			const res = await request.get(font).buffer(true).expect(200);

			expect(res.headers).to.have.property('content-type', 'font/woff2');
			expect(res.headers).to.have.property('cache-control', 'public, max-age=0');
			expect(res.headers).to.have.property('accept-ranges', 'bytes');
			expect(res.headers).to.have.property('access-control-allow-origin', '*');
			expect(res.headers.etag).to.match(/^W\/"/);
			expect(res.headers).to.not.have.property('last-modified');
		});

		it('answers HEAD without a body, 304 to its ETag, 206 to a range and 416 past the end', async () => {
			const { headers } = await request.get(font).buffer(true).expect(200);

			const head = await request.head(font).expect(200);
			expect(head.headers).to.have.property('content-length', headers['content-length']);
			expect(head.text).to.equal(undefined);

			await request.get(font).set('If-None-Match', headers.etag).expect(304);

			const range = await request.get(font).set('Range', 'bytes=0-9').buffer(true).expect(206);
			expect(range.headers).to.have.property('content-range', `bytes 0-9/${headers['content-length']}`);

			await request.get(font).set('Range', 'bytes=999999999-').expect(416);
		});

		it('serves the bundle chunks named in the page as immutable', async () => {
			const res = await request.get(chunk).buffer(true).expect(200);

			expect(res.headers).to.have.property('content-type', 'text/javascript; charset=utf-8');
			expect(res.headers).to.have.property('cache-control', 'public, max-age=31536000, immutable');
		});

		it('answers 404 without caching to a missing bundle chunk', async () => {
			const res = await request.get('/bundle/missing-chunk.js').expect(404);

			expect(res.headers).to.have.property('cache-control', 'no-cache');
			expect(res.headers).to.have.property('access-control-allow-origin', '*');
		});

		it('serves the favicon and the livechat demo page', async () => {
			const favicon = await request.get('/favicon.ico').buffer(true).expect(200);
			const demo = await request.get('/packages/rocketchat_livechat/assets/demo.html').expect(200);

			expect(favicon.headers).to.have.property('content-type', 'image/vnd.microsoft.icon');
			expect(demo.headers).to.have.property('content-type', 'text/html; charset=utf-8');
		});

		it('leaves a file path in another case, a traversal attempt and a file that is not shipped to the client page', async () => {
			for (const target of [
				'/FONTS/InterVariable.woff2',
				'/fonts/%2e%2e/%2e%2e/private/vite-manifest.json',
				'/packages/rocketchat_livechat/assets/rocketchat-livechat.min.js',
			]) {
				expectClientPage(await request.get(target));
			}
		});

		it('serves client files to a browser that gets the unsupported-browser page', async () => {
			for (const target of [font, chunk]) {
				await request.get(target).set('User-Agent', IE10).buffer(true).expect(200);
				await request.get(target).set('Cookie', 'browser_version_check=force').buffer(true).expect(200);
			}
		});

		describe('with a forced caching version', () => {
			const version = `web-client-files-${Date.now()}`;
			let forcedVersion: ISetting['value'];

			before(async () => {
				forcedVersion = await getSettingValueById('Troubleshoot_Force_Caching_Version');
				await updateSetting('Troubleshoot_Force_Caching_Version', version);
			});

			after(() => updateSetting('Troubleshoot_Force_Caching_Version', forcedVersion));

			it('sets the cache_version cookie once on client files and default asset files', async () => {
				for (const target of [font, chunk, '/bundle/missing-chunk.js', '/assets/favicon.svg']) {
					const res = await request.get(target).buffer(true);
					const cookies = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];

					expect(
						cookies.filter((cookie) => cookie.startsWith(`cache_version=${version}`)),
						target,
					).to.have.lengthOf(1);
					expect(res.headers, target).to.have.property('clear-site-data', '"cache"');
				}
			});
		});
	});

	describe('background effects', () => {
		it('serves every file the REST API names, to be cached for a year', async () => {
			const { body } = await request.get(api('video-conference.backgroundEffects')).set(credentials).expect(200);

			expect(body.presets).to.not.have.lengthOf(0);

			const files: string[] = [
				body.model,
				`${body.runtime}/vision_wasm_internal.wasm`,
				...body.presets.map((preset: { path: string }) => preset.path),
			];
			for (const file of files) {
				const res = await request.get(`/${file}`).buffer(true).expect(200);

				expect(res.headers, file).to.have.property('cache-control', 'public, max-age=31536000, immutable');
			}
		});

		it('names the files only to a logged in user', async () => {
			await request.get(api('video-conference.backgroundEffects')).expect(401);
		});

		it('answers 404 to other methods, other files and the bare path', async () => {
			const { body } = await request.get(api('video-conference.backgroundEffects')).set(credentials).expect(200);

			await request.post(`/${body.model}`).expect(404);
			await request.get('/video-conference/background-effects/manifest.json').expect(404);
			await request.get('/video-conference/background-effects').expect(404);
		});
	});

	describe('routing shared by these paths', () => {
		let user: TestUser<IUser>;
		let userCredentials: Credentials;

		before(async () => {
			user = await createUser();
			userCredentials = await login(user.username, password);
		});

		after(() => deleteUser(user));

		const routes = [
			'/avatar/rocket.cat',
			'/file-upload/unknown-id/x.png',
			'/data-export/unknown-id',
			'/assets/favicon.svg',
			'/emoji-custom/unknown.png',
			'/custom-sounds/unknown.mp3',
			'/i18n/en.json',
			'/robots.txt',
			'/file-decrypt/x',
			'/video-conference/rnnoise/rnnoise.wasm',
			'/video-conference/background-effects/unknown.png',
		];

		it('sends Access-Control-Allow-Origin: * on every route, whatever the status', async () => {
			for (const target of routes) {
				const res = await request.get(target).buffer(true);

				expect(res.headers, target).to.have.property('access-control-allow-origin', '*');
			}
		});

		describe('with a forced caching version', () => {
			const version = `http-routes-${Date.now()}`;
			let forcedVersion: ISetting['value'];

			before(async () => {
				forcedVersion = await getSettingValueById('Troubleshoot_Force_Caching_Version');
				await updateSetting('Troubleshoot_Force_Caching_Version', version);
			});

			after(() => updateSetting('Troubleshoot_Force_Caching_Version', forcedVersion));

			it('sets the cache_version cookie and clears the site cache on every route for a client without it', async () => {
				for (const target of routes) {
					const res = await request.get(target).buffer(true);

					expect(res.headers, target).to.have.property('clear-site-data', '"cache"');
					expect(res.headers['set-cookie'], target).to.satisfy((cookies: string[]) =>
						cookies.some((cookie) => cookie.startsWith(`cache_version=${version}`)),
					);
				}
			});

			it('leaves a client that already has the version alone', async () => {
				for (const target of routes) {
					const res = await request.get(target).set('Cookie', `cache_version=${version}`).buffer(true);

					expect(res.headers, target).to.not.have.property('clear-site-data');
				}
			});
		});

		it('leaves the routes outside this set as they are', async () => {
			const forced = { Cookie: 'browser_version_check=force' };
			const staticFile = await request.get('/images/logo/logo.svg').set(forced).expect(200);
			const theme = await request.get('/theme.css').set(forced).expect(200);
			const info = await request.get('/api/info').set(forced).expect(200);

			expect(staticFile.headers).to.have.property('content-type', 'image/svg+xml');
			expect(theme.headers).to.have.property('content-type', 'text/css; charset=UTF-8');
			expect(info.headers).to.have.property('content-type', 'application/json');
		});

		it('leaves the mounted paths in another case to the client page', async () => {
			for (const path of [
				`/AVATAR/${user.username}`,
				'/I18N/en.json',
				'/ASSETS/favicon.svg',
				'/EMOJI-CUSTOM/unknown.png',
				'/FILE-DECRYPT/x',
				'/ROBOTS.TXT',
			]) {
				expectClientPage(await request.get(path));
			}
		});

		it('leaves paths that only start with a mounted path to the client page', async () => {
			expectClientPage(await request.get('/avatarfoo'));
			expectClientPage(await request.get('/avatar.png'));
		});

		it('shows the unsupported-browser page to a forced check or IE 10, but serves them avatars, data exports and robots.txt', async () => {
			expectUnsupportedBrowserPage(await request.get('/home').set('Cookie', 'browser_version_check=force'));
			expectUnsupportedBrowserPage(await request.get('/home').set('User-Agent', IE10));

			const targets: [path: string, status: number, contentType: string | undefined][] = [
				[`/avatar/${user.username}`, 200, 'image/svg+xml'],
				['/avatar/uid/unknown-id', 404, undefined],
				['/data-export/unknown-id', 404, undefined],
				['/robots.txt', 200, 'text/plain; charset=UTF-8'],
			];
			for (const [target, status, contentType] of targets) {
				const unchecked = await request.get(target).buffer(true).parse(asText);
				for (const res of [
					await request.get(target).set('Cookie', 'browser_version_check=force').buffer(true).parse(asText),
					await request.get(target).set('User-Agent', IE10).buffer(true).parse(asText),
				]) {
					expect(res.status, target).to.equal(status);
					expect(res.headers['content-type'], target).to.equal(contentType);
					expect(res.body, target).to.equal(unchecked.body);
				}
			}
		});

		it('lets the bypass cookie through to the route', async () => {
			const res = await request
				.get(`/avatar/${user.username}`)
				.set('Cookie', 'browser_version_check=bypass')
				.set('User-Agent', IE10)
				.expect(200);

			expect(res.headers).to.have.property('content-type', 'image/svg+xml');
		});

		it('answers the other routes regardless of the browser check', async () => {
			const forced = { Cookie: 'browser_version_check=force' };

			expect((await request.get('/i18n/en.json').set(forced).expect(200)).headers).to.have.property('content-type', 'application/json');
			expect((await request.get('/assets/favicon.svg').set(forced).expect(200)).headers).to.have.property('content-type', 'image/svg+xml');
			expect((await request.get('/file-decrypt/x').set(forced).expect(404)).text).to.equal('Not found');
			expect((await request.get('/video-conference/rnnoise/rnnoise.wasm').set(forced).buffer(true).expect(200)).headers).to.have.property(
				'content-type',
				'application/wasm',
			);
			await request.get('/emoji-custom/').set(forced).expect(403);
			await request.get('/custom-sounds/').set(forced).expect(403);
			await request.get('/file-upload/unknown-id/x.png').set(forced).set(userCredentials).expect(404);
		});

		it('serves an absolute-form request target like the origin-form one', async () => {
			const { hostname, port, host } = new URL(apiUrl);
			const status = await new Promise<number | undefined>((resolve, reject) => {
				http
					.get({ hostname, port, path: `${apiUrl}/i18n/en.json`, headers: { host } }, (res) => {
						res.resume();
						resolve(res.statusCode);
					})
					.on('error', reject);
			});

			expect(status).to.equal(200);
		});
	});

	describe('requests no route answers', () => {
		it('answers 405 with the allowed methods to a method other than GET, HEAD and OPTIONS', async () => {
			const res = await request.post('/no-route-here').expect(405);

			expect(res.headers).to.have.property('allow', 'OPTIONS, GET, HEAD');
			await request.delete('/no-route-here').expect(405);
		});

		it('answers 200 with the allowed methods to OPTIONS', async () => {
			const res = await request.options('/no-route-here').expect(200);

			expect(res.headers).to.have.property('allow', 'OPTIONS, GET, HEAD');
		});

		it('answers 404 to a WebSocket upgrade on a path no handler serves', async () => {
			const status = await new Promise<number | undefined>((resolve, reject) => {
				http
					.get(`${apiUrl}/no-route-here`, {
						headers: {
							'Connection': 'Upgrade',
							'Upgrade': 'websocket',
							'Sec-WebSocket-Version': '13',
							'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
						},
					})
					.on('response', (res) => {
						res.resume();
						resolve(res.statusCode);
					})
					.on('upgrade', () => reject(new Error('upgraded')))
					.on('error', reject);
			});

			expect(status).to.equal(404);
		});
	});

	describe('compression', () => {
		const COMPRESSION_THRESHOLD = 1024;
		const largeAnswer = { count: 100 };
		const smallAnswer = { count: 1 };

		let room: IRoom;
		let fileUrl: string;
		let fileSize: number;

		before(async () => {
			room = (await createRoom({ type: 'c', name: `http-routes-compression-${Date.now()}` })).body.channel;
			const { message } = await uploadFileToRC(room._id, imgURL, 'http routes compression', { request, credentials });
			const file = message.files?.[0];
			fileUrl = `/file-upload/${file?._id}/${encodeURIComponent(file?.name ?? '')}`;
			fileSize = file?.size ?? 0;
		});

		after(() => deleteRoom({ type: 'c', roomId: room._id }));

		const uncompressed = (query: Record<string, number>) =>
			request.get(api('settings.public')).query(query).set('Accept-Encoding', 'identity').expect(200);

		it('gzips a REST answer of 1 KB or more', async () => {
			const identity = await uncompressed(largeAnswer);
			expect(Number(identity.headers['content-length'])).to.be.at.least(COMPRESSION_THRESHOLD);

			const res = await request.get(api('settings.public')).query(largeAnswer).set('Accept-Encoding', 'gzip').expect(200);

			expect(res.headers).to.have.property('content-encoding', 'gzip');
			expect(res.headers).to.have.property('vary', 'Accept-Encoding');
			expect(res.headers).to.not.have.property('content-length');
			expect(res.body.settings).to.have.length(identity.body.settings.length);
		});

		it('leaves a REST answer under 1 KB uncompressed', async () => {
			expect(Number((await uncompressed(smallAnswer)).headers['content-length'])).to.be.below(COMPRESSION_THRESHOLD);

			const res = await request.get(api('settings.public')).query(smallAnswer).set('Accept-Encoding', 'gzip').expect(200);

			expect(res.headers).to.not.have.property('content-encoding');
			expect(res.headers).to.have.property('vary', 'Accept-Encoding');
		});

		it('leaves a REST answer uncompressed for a request with x-no-compression', async () => {
			const res = await request
				.get(api('settings.public'))
				.query(largeAnswer)
				.set('Accept-Encoding', 'gzip')
				.set('x-no-compression', '1')
				.expect(200);

			expect(res.headers).to.not.have.property('content-encoding');
			expect(res.headers).to.not.have.property('vary');
			expect(Number(res.headers['content-length'])).to.be.at.least(COMPRESSION_THRESHOLD);
		});

		it('sends a GridFS upload gzipped exactly once', async () => {
			const { status, headers, body } = await new Promise<{ status?: number; headers: http.IncomingHttpHeaders; body: Buffer }>(
				(resolve, reject) => {
					http
						.get(new URL(fileUrl, apiUrl), { headers: { ...credentials, 'Accept-Encoding': 'gzip' } }, (res) => {
							const chunks: Buffer[] = [];
							res.on('data', (chunk: Buffer) => chunks.push(chunk));
							res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
						})
						.on('error', reject);
				},
			);
			const decoded = zlib.gunzipSync(body);

			expect(status).to.equal(200);
			expect(headers).to.have.property('content-encoding', 'gzip');
			expect(decoded).to.have.length(fileSize);
			expect(decoded.subarray(0, 4).toString('hex')).to.equal('89504e47');
		});
	});
});

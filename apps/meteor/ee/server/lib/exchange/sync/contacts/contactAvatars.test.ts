import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const findOneContactAvatar = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const findContactAvatars = mocks.fn();
const setAvatarETag = mocks.fn();
const unsetAvatarETags = mocks.fn();
const insert = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const deleteById = mocks.fn();
const deleteFile = mocks.fn<(...args: unknown[]) => Promise<unknown>>();

const photo = { kind: 'upsert' as const, externalId: 'e1', data: new Uint8Array([1, 2, 3]), contentType: 'image/png' };

describe('contactAvatars', () => {
	let deleteContactAvatars: (typeof import('./contactAvatars'))['deleteContactAvatars'];
	let saveContactAvatar: (typeof import('./contactAvatars'))['saveContactAvatar'];

	before(() => {
		mockModel('Avatars', {
			findOneContactAvatar,
			findContactAvatars,
		});
		mockModel('Contacts', {
			setAvatarETag,
			unsetAvatarETags,
		});
		mock.module('../../../../../../server/lib/media/file-upload', {
			exports: {
				FileUpload: {
					getStore: () => ({ insert, deleteById }),
					getStoreByName: () => ({ delete: deleteFile }),
				},
			},
		});
		({ deleteContactAvatars, saveContactAvatar } = requireFresh<typeof import('./contactAvatars')>(require, './contactAvatars'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mocks.resetAllMocks();
	});

	it('gives the contact a new avatar ETag for every photo it stores, so a cached image is never reused', async () => {
		findOneContactAvatar.mockResolvedValue({ _id: 'old-file' });
		insert.mockResolvedValue({ _id: 'new-file', etag: 'new-etag' });

		await saveContactAvatar('uid', 'c1', photo);

		expect(deleteById).toHaveBeenCalledWith('old-file');
		expect(setAvatarETag).toHaveBeenCalledWith('c1', 'new-etag');
	});

	it('clears the avatar ETag before replacing a photo, so a failed upload never leaves the URL on the deleted one', async () => {
		findOneContactAvatar.mockResolvedValue({ _id: 'old-file' });
		insert.mockRejectedValue(new Error('store down'));

		await expect(saveContactAvatar('uid', 'c1', photo)).rejects.toThrow('store down');

		expect(unsetAvatarETags).toHaveBeenCalledWith(['c1']);
		expect(setAvatarETag).not.toHaveBeenCalled();
	});

	it('clears the avatar ETag of only the contacts whose photos it deletes, so they fall back to initials', async () => {
		findContactAvatars.mockReturnValue({ toArray: async () => [{ _id: 'f1', store: 'GridFS:Avatars', contactId: 'c1' }] });

		await deleteContactAvatars(['c1', 'c2']);

		expect(deleteFile).toHaveBeenCalledWith('f1');
		expect(unsetAvatarETags).toHaveBeenCalledWith(['c1']);
	});

	it('keeps the avatar ETag when deleting a photo fails, so the photo still shown is never cached under a new URL', async () => {
		findContactAvatars.mockReturnValue({ toArray: async () => [{ _id: 'f1', store: 'GridFS:Avatars', contactId: 'c1' }] });
		deleteFile.mockRejectedValue(new Error('store down'));

		await expect(deleteContactAvatars(['c1'])).rejects.toThrow('store down');

		expect(unsetAvatarETags).not.toHaveBeenCalled();
	});
});

import { deleteContactAvatars, saveContactAvatar } from './contactAvatars';

const findOneContactAvatar = jest.fn();
const findContactAvatars = jest.fn();
const setAvatarETag = jest.fn();
const unsetAvatarETags = jest.fn();

const insert = jest.fn();
const deleteById = jest.fn();
const deleteFile = jest.fn();

jest.mock('@rocket.chat/models', () => ({
	Avatars: {
		findOneContactAvatar: (...args: unknown[]) => findOneContactAvatar(...args),
		findContactAvatars: (...args: unknown[]) => findContactAvatars(...args),
	},
	Contacts: {
		setAvatarETag: (...args: unknown[]) => setAvatarETag(...args),
		unsetAvatarETags: (...args: unknown[]) => unsetAvatarETags(...args),
	},
}));

jest.mock('../../../../../../server/lib/media/file-upload', () => ({
	FileUpload: {
		getStore: () => ({ insert, deleteById }),
		getStoreByName: () => ({ delete: deleteFile }),
	},
}));

const photo = { kind: 'upsert' as const, externalId: 'e1', data: new Uint8Array([1, 2, 3]), contentType: 'image/png' };

describe('contactAvatars', () => {
	beforeEach(() => {
		jest.resetAllMocks();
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

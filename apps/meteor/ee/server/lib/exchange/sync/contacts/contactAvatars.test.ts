import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const sandbox = sinon.createSandbox();
const findOneContactAvatar = sandbox.stub<[...args: unknown[]], Promise<unknown>>();
const findContactAvatars = sandbox.stub();
const setAvatarETag = sandbox.stub();
const unsetAvatarETags = sandbox.stub();
const insert = sandbox.stub<[...args: unknown[]], Promise<unknown>>();
const deleteById = sandbox.stub();
const deleteFile = sandbox.stub<[...args: unknown[]], Promise<unknown>>();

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
		sandbox.reset();
	});

	it('gives the contact a new avatar ETag for every photo it stores, so a cached image is never reused', async () => {
		findOneContactAvatar.resolves({ _id: 'old-file' });
		insert.resolves({ _id: 'new-file', etag: 'new-etag' });

		await saveContactAvatar('uid', 'c1', photo);

		sinon.assert.calledWithExactly(deleteById, 'old-file');
		sinon.assert.calledWithExactly(setAvatarETag, 'c1', 'new-etag');
	});

	it('clears the avatar ETag before replacing a photo, so a failed upload never leaves the URL on the deleted one', async () => {
		findOneContactAvatar.resolves({ _id: 'old-file' });
		insert.rejects(new Error('store down'));

		await expect(saveContactAvatar('uid', 'c1', photo)).to.be.rejectedWith('store down');

		sinon.assert.calledWithExactly(unsetAvatarETags, ['c1']);
		expect(setAvatarETag.called).to.be.false;
	});

	it('clears the avatar ETag of only the contacts whose photos it deletes, so they fall back to initials', async () => {
		findContactAvatars.returns({ toArray: async () => [{ _id: 'f1', store: 'GridFS:Avatars', contactId: 'c1' }] });

		await deleteContactAvatars(['c1', 'c2']);

		sinon.assert.calledWithExactly(deleteFile, 'f1');
		sinon.assert.calledWithExactly(unsetAvatarETags, ['c1']);
	});

	it('keeps the avatar ETag when deleting a photo fails, so the photo still shown is never cached under a new URL', async () => {
		findContactAvatars.returns({ toArray: async () => [{ _id: 'f1', store: 'GridFS:Avatars', contactId: 'c1' }] });
		deleteFile.rejects(new Error('store down'));

		await expect(deleteContactAvatars(['c1'])).to.be.rejectedWith('store down');

		expect(unsetAvatarETags.called).to.be.false;
	});
});

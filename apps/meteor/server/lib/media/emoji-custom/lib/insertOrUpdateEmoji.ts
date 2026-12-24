import { api, ClientSafeError } from '@rocket.chat/core-services';
import { EmojiCustom } from '@rocket.chat/models';
import limax from 'limax';

import { trim } from '../../../../../lib/utils/stringUtils';
import { hasPermissionAsync } from '../../../authorization/hasPermission';
import { SystemLogger } from '../../../logger/system';
import { RocketChatFileEmojiCustomInstance } from '../startup/emoji-custom';

export type EmojiData = {
	_id?: string;
	name: string;
	aliases?: string;
	extension: string;
	previousName?: string;
	previousExtension?: string;
	newFile?: boolean;
};

type EmojiDataWithParsedAliases = Omit<EmojiData, 'aliases' | '_id'> & { _id: string; aliases: string[] };

export async function insertOrUpdateEmoji(userId: string | null, emojiData: EmojiData): Promise<EmojiDataWithParsedAliases> {
	if (!userId || !(await hasPermissionAsync(userId, 'manage-emoji'))) {
		throw new ClientSafeError('not_authorized');
	}

	if (!trim(emojiData.name)) {
		throw new ClientSafeError('error-the-field-is-required', 'The field Name is required', {
			method: 'insertOrUpdateEmoji',
			field: 'Name',
		});
	}

	emojiData.name = limax(emojiData.name, { replacement: '_' });

	// allow all characters except colon, whitespace, comma, >, <, &, ", ', /, \, (, )
	// more practical than allowing specific sets of characters; also allows foreign languages
	const nameValidation = /[\s,:><&"'/\\()]/;
	const aliasValidation = /[:><&|"'/\\()]/;

	// silently strip colon; this allows for uploading :emojiname: as emojiname
	emojiData.name = emojiData.name.replace(/:/g, '');
	emojiData.aliases = emojiData.aliases?.replace(/:/g, '');

	if (nameValidation.test(emojiData.name)) {
		throw new ClientSafeError('error-input-is-not-a-valid-field', `${emojiData.name} is not a valid name`, {
			method: 'insertOrUpdateEmoji',
			input: emojiData.name,
			field: 'Name',
		});
	}

	let aliases: string[] = [];
	if (emojiData.aliases) {
		if (aliasValidation.test(emojiData.aliases)) {
			throw new ClientSafeError('error-input-is-not-a-valid-field', `${emojiData.aliases} is not a valid alias set`, {
				method: 'insertOrUpdateEmoji',
				input: emojiData.aliases,
				field: 'Alias_Set',
			});
		}
		aliases = emojiData.aliases
			.split(/\s*,\s*/)
			.filter(Boolean)
			.map((alias) => limax(alias, { replacement: '_' }))
			.filter((alias) => alias !== emojiData.name);
	}

	emojiData.extension = emojiData.extension === 'svg+xml' ? 'png' : emojiData.extension;

	const conflictingEmoji = await EmojiCustom.findOneByNamesOrAliases([emojiData.name, ...aliases], emojiData._id, {
		projection: { _id: 1 },
	});

	if (conflictingEmoji) {
		throw new ClientSafeError(
			'Custom_Emoji_Error_Name_Or_Alias_Already_In_Use',
			'The custom emoji or one of its aliases is already in use',
			{
				method: 'insertOrUpdateEmoji',
			},
		);
	}

	if (typeof emojiData.extension === 'undefined') {
		throw new ClientSafeError('error-the-field-is-required', 'The custom emoji file is required', {
			method: 'insertOrUpdateEmoji',
		});
	}

	if (!emojiData._id) {
		// insert emoji
		const createEmoji = {
			name: emojiData.name,
			aliases,
			extension: emojiData.extension,
		};

		const _id = (await EmojiCustom.create(createEmoji)).insertedId;

		void api.broadcast('emoji.updateCustom', createEmoji);

		return { ...emojiData, ...createEmoji, _id };
	}

	// update emoji
	let previousFileToDelete: string | undefined;
	if (emojiData.newFile) {
		await RocketChatFileEmojiCustomInstance.deleteFile(encodeURIComponent(`${emojiData.name}.${emojiData.extension}`));
		await RocketChatFileEmojiCustomInstance.deleteFile(encodeURIComponent(`${emojiData.name}.${emojiData.previousExtension}`));
		await RocketChatFileEmojiCustomInstance.deleteFile(encodeURIComponent(`${emojiData.previousName}.${emojiData.extension}`));
		await RocketChatFileEmojiCustomInstance.deleteFile(encodeURIComponent(`${emojiData.previousName}.${emojiData.previousExtension}`));

		await EmojiCustom.setExtension(emojiData._id, emojiData.extension);
	} else if (emojiData.name !== emojiData.previousName) {
		const previousFile = encodeURIComponent(`${emojiData.previousName}.${emojiData.previousExtension}`);
		const rs = await RocketChatFileEmojiCustomInstance.getFileWithReadStream(previousFile);

		if (rs) {
			await RocketChatFileEmojiCustomInstance.copyFile(
				rs.readStream,
				encodeURIComponent(`${emojiData.name}.${emojiData.previousExtension}`),
				rs.contentType ?? 'application/octet-stream',
				(err) => SystemLogger.warn({ msg: 'Failed to clean up a custom emoji image copy', err, emojiId: emojiData._id }),
			);
			previousFileToDelete = previousFile;
		}
	}

	// Keep both images if a metadata write fails. A database error can leave
	// either name in use, depending on which writes the server applied.
	if (emojiData.name !== emojiData.previousName) {
		await EmojiCustom.setName(emojiData._id, emojiData.name);
	}

	if (emojiData.aliases) {
		await EmojiCustom.setAliases(emojiData._id, aliases);
	} else {
		await EmojiCustom.setAliases(emojiData._id, []);
	}

	if (previousFileToDelete) {
		await RocketChatFileEmojiCustomInstance.deleteFile(previousFileToDelete).catch((err: unknown) => {
			SystemLogger.warn({ msg: 'Failed to remove the old custom emoji image after rename', err, emojiId: emojiData._id });
		});
	}

	void api.broadcast('emoji.updateCustom', { ...emojiData, aliases });

	return { ...emojiData, aliases } as EmojiDataWithParsedAliases;
}

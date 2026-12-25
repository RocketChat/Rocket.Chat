import {
	Stack,
	Button,
	ButtonGroup,
	TextInput,
	Field,
	FieldGroup,
	FieldLabel,
	FieldRow,
	FieldError,
	IconButton,
} from '@rocket.chat/fuselage';
import {
	GenericModal,
	ContextualbarScrollableContent,
	ContextualbarFooter,
	useEndpointMutation,
	useEndpointUploadMutation,
	useSingleFileInput,
} from '@rocket.chat/ui-client';
import { useSetModal, useAbsoluteUrl, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import type { ChangeEvent } from 'react';
import { useCallback, useId, useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';

import EmojiPreview from './layout/EmojiPreview';

export type EditCustomEmojiProps = {
	close: () => void;
	onChange: () => void;
	data: {
		_id: string;
		name: string;
		aliases: string[];
		extension: string;
		etag?: string;
	};
};

const EditCustomEmoji = ({ close, onChange, data, ...props }: EditCustomEmojiProps) => {
	const { t } = useTranslation();
	const emojiLabelId = useId();
	const setModal = useSetModal();
	const absoluteUrl = useAbsoluteUrl();
	const queryClient = useQueryClient();
	const [errors, setErrors] = useState({ name: false, aliases: false });

	const { _id, name: previousName, aliases: previousAliases } = data || {};

	const [name, setName] = useState(() => data?.name ?? '');
	const [aliases, setAliases] = useState(() => data?.aliases?.join(', ') ?? '');
	const [emojiFile, setEmojiFile] = useState<Blob>();
	const [emojiPreviewUrl, setEmojiPreviewUrl] = useState<string | null>(null);

	useLayoutEffect(() => {
		if (!emojiFile) {
			setEmojiPreviewUrl(null);
			return;
		}

		const previewUrl = URL.createObjectURL(emojiFile);
		setEmojiPreviewUrl(previewUrl);

		return () => {
			URL.revokeObjectURL(previewUrl);
		};
	}, [emojiFile]);

	const newEmojiPreview = useMemo(() => {
		if (emojiPreviewUrl) {
			return emojiPreviewUrl;
		}

		if (data) {
			return absoluteUrl(`/emoji-custom/${encodeURIComponent(data.name)}.${data.extension}${data.etag ? `?etag=${data.etag}` : ''}`);
		}

		return null;
	}, [absoluteUrl, data, emojiPreviewUrl]);

	useEffect(() => {
		setName(previousName || '');
		setAliases(previousAliases?.join(', ') || '');
	}, [previousName, previousAliases, _id]);

	const hasUnsavedChanges = useMemo(
		() => previousName !== name || aliases !== previousAliases.join(', ') || !!emojiFile,
		[previousName, name, aliases, previousAliases, emojiFile],
	);

	const { mutateAsync: saveAction } = useEndpointUploadMutation('/v1/emoji-custom.update', {
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('Custom_Emoji_Updated_Successfully') });
			queryClient.invalidateQueries({ queryKey: ['emoji-custom.list'] });
			onChange();
			close();
		},
	});

	const handleSave = useCallback(async () => {
		if (!name) {
			return setErrors((prevState) => ({ ...prevState, name: true }));
		}

		if (name === aliases) {
			return setErrors((prevState) => ({ ...prevState, aliases: true }));
		}

		if (!emojiFile && !newEmojiPreview) {
			return;
		}

		const formData = new FormData();
		if (emojiFile) {
			formData.append('emoji', emojiFile);
		}
		formData.append('_id', _id);
		formData.append('name', name);
		formData.append('aliases', aliases);
		await saveAction(formData);
	}, [emojiFile, _id, name, aliases, saveAction, newEmojiPreview]);

	const dispatchToastMessage = useToastMessageDispatch();

	const { mutateAsync: deleteAction } = useEndpointMutation('POST', '/v1/emoji-custom.delete', {
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('Custom_Emoji_Has_Been_Deleted') });
			queryClient.invalidateQueries({ queryKey: ['emoji-custom.list'] });
		},
		onSettled: () => {
			onChange();
			setModal(null);
			close();
		},
	});

	const handleDeleteButtonClick = useCallback(() => {
		const handleDelete = async () => {
			await deleteAction({ emojiId: _id });
		};

		const handleCancel = () => {
			setModal(null);
		};

		setModal(
			<GenericModal variant='danger' onConfirm={handleDelete} onCancel={handleCancel} onClose={handleCancel} confirmText={t('Delete')}>
				{t('Custom_Emoji_Delete_Warning')}
			</GenericModal>,
		);
	}, [setModal, deleteAction, _id, t]);

	const handleChangeAliases = useCallback(
		(e: ChangeEvent<HTMLInputElement>) => {
			if (e.currentTarget.value !== name) {
				setErrors((prevState) => ({ ...prevState, aliases: false }));
			}

			return setAliases(e.currentTarget.value);
		},
		[setAliases, name],
	);

	const [clickUpload] = useSingleFileInput(setEmojiFile, 'emoji');

	const handleChangeName = (e: ChangeEvent<HTMLInputElement>): void => {
		if (e.currentTarget.value !== '') {
			setErrors((prevState) => ({ ...prevState, name: false }));
		}

		return setName(e.currentTarget.value);
	};

	return (
		<>
			<ContextualbarScrollableContent {...props}>
				<FieldGroup>
					<Field>
						<FieldLabel>{t('Name')}</FieldLabel>
						<FieldRow>
							<TextInput value={name} onChange={handleChangeName} placeholder={t('Name')} />
						</FieldRow>
						{errors.name && <FieldError>{t('Required_field', { field: t('Name') })}</FieldError>}
					</Field>
					<Field>
						<FieldLabel>{t('Aliases')}</FieldLabel>
						<FieldRow>
							<TextInput value={aliases} onChange={handleChangeAliases} placeholder={t('Aliases')} />
						</FieldRow>
						{errors.aliases && <FieldError>{t('Custom_Emoji_Error_Same_Name_And_Alias')}</FieldError>}
					</Field>
					<Field>
						<FieldRow>
							<FieldLabel id={emojiLabelId}>{t('Custom_Emoji')}</FieldLabel>
							<IconButton aria-labelledby={emojiLabelId} variant='secondary' size='small' icon='upload' onClick={clickUpload} />
						</FieldRow>
						{newEmojiPreview && <EmojiPreview src={newEmojiPreview} alt={t('Custom_Emoji')} />}
					</Field>
				</FieldGroup>
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<Stack gap='x8'>
					<ButtonGroup stretch>
						<Button onClick={close}>{t('Cancel')}</Button>
						<Button variant='primary' onClick={handleSave} disabled={!hasUnsavedChanges}>
							{t('Save')}
						</Button>
					</ButtonGroup>
					<ButtonGroup stretch>
						<Button icon='trash' variant='danger' onClick={handleDeleteButtonClick}>
							{t('Delete')}
						</Button>
					</ButtonGroup>
				</Stack>
			</ContextualbarFooter>
		</>
	);
};

export default EditCustomEmoji;

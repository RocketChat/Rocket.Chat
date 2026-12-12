import type { IUser, AvatarObject } from '@rocket.chat/core-typings';
import { css } from '@rocket.chat/css-in-js';
import { Box, Button, Avatar, IconButton, useStyle } from '@rocket.chat/fuselage';
import { Field, FieldLabel, FieldRow, FieldError, TextInput } from '@rocket.chat/fuselage-forms';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { useSingleFileInput } from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useSetting } from '@rocket.chat/ui-contexts';
import type { ReactElement, ChangeEvent } from 'react';
import { useState, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { UserAvatarSuggestion } from './UserAvatarSuggestion';
import UserAvatarSuggestions from './UserAvatarSuggestions';
import { readFileAsDataURL } from './readFileAsDataURL';
import { isSafeAvatarUrl } from '../../../lib/utils/isSafeAvatarUrl';
import { isValidImageFormat } from '../../../lib/utils/isValidImageFormat';

export type UserAvatarEditorProps = {
	currentUsername: IUser['username'];
	username: IUser['username'];
	avatarObj?: AvatarObject;
	setAvatarObj: (obj: AvatarObject) => void;
	disabled?: boolean;
	etag: IUser['avatarETag'];
	name: IUser['name'];
};

function UserAvatarEditor({ currentUsername, username, avatarObj, setAvatarObj, name, disabled, etag }: UserAvatarEditorProps): ReactElement {
	const { t } = useTranslation();
	const useFullNameForDefaultAvatar = useSetting('UI_Use_Name_Avatar');
	const rotateImages = useSetting('FileUpload_RotateImages');
	const avatarClassName = useStyle(css`
		image-orientation: ${rotateImages ? 'from-image' : 'none'};
	`);
	const [avatarFromUrl, setAvatarFromUrl] = useState('');
	const [newAvatarSource, setNewAvatarSource] = useState<string>();
	const dispatchToastMessage = useToastMessageDispatch();
	const [avatarUrlError, setAvatarUrlError] = useState<string | undefined>(undefined);
	const previousAvatarObjRef = useRef(avatarObj);
	const avatarSelectionGenerationRef = useRef(0);

	useEffect(() => {
		const previous = previousAvatarObjRef.current;
		previousAvatarObjRef.current = avatarObj;

		if (previous && !avatarObj) {
			avatarSelectionGenerationRef.current += 1;
			setNewAvatarSource(undefined);
			setAvatarFromUrl('');
			setAvatarUrlError(undefined);
		}
	}, [avatarObj]);

	const setUploadedPreview = useCallback(
		async (file: File, avatarObj: AvatarObject) => {
			const avatarSelectionGeneration = ++avatarSelectionGenerationRef.current;
			setAvatarObj(avatarObj);
			try {
				const dataURL = await readFileAsDataURL(file);

				if (avatarSelectionGeneration !== avatarSelectionGenerationRef.current) {
					return;
				}

				const isValid = await isValidImageFormat(dataURL);

				if (avatarSelectionGeneration !== avatarSelectionGenerationRef.current) {
					return;
				}

				if (isValid) {
					setNewAvatarSource(dataURL);
				}
			} catch (error) {
				if (avatarSelectionGeneration === avatarSelectionGenerationRef.current) {
					dispatchToastMessage({ type: 'error', message: t('Avatar_format_invalid') });
				}
			}
		},
		[setAvatarObj, t, dispatchToastMessage],
	);

	const [clickUpload] = useSingleFileInput(setUploadedPreview);

	const canAddUrl = !disabled && Boolean(avatarFromUrl) && !avatarUrlError;

	const handleAddUrl = async (): Promise<void> => {
		if (!canAddUrl) {
			return;
		}

		if (!isSafeAvatarUrl(avatarFromUrl)) {
			setAvatarUrlError(t('error-invalid-image-url'));
			return;
		}

		const avatarSelectionGeneration = ++avatarSelectionGenerationRef.current;
		const isValid = await isValidImageFormat(avatarFromUrl);

		if (avatarSelectionGeneration !== avatarSelectionGenerationRef.current) {
			return;
		}

		if (!isValid) {
			setAvatarUrlError(t('error-invalid-image-url'));
			return;
		}

		setNewAvatarSource(avatarFromUrl);
		setAvatarObj({ avatarUrl: avatarFromUrl });
		setAvatarUrlError(undefined);
		dispatchToastMessage({ type: 'info', message: t('Avatar_preview_updated') });
	};

	const clickReset = (): void => {
		avatarSelectionGenerationRef.current += 1;
		const defaultAvatarUsername = useFullNameForDefaultAvatar ? name : username;
		setNewAvatarSource(`/avatar/%40${defaultAvatarUsername}${etag ? `?etag=${etag}` : ''}`);
		setAvatarObj('reset');
	};

	const url = newAvatarSource;

	const handleAvatarFromUrlChange = (event: ChangeEvent<HTMLInputElement>): void => {
		if (avatarUrlError) {
			setAvatarUrlError(undefined);
		}
		const { value } = event.currentTarget;
		setAvatarFromUrl(value);
	};

	const handleSelectSuggestion = useCallback(
		(suggestion: UserAvatarSuggestion) => {
			avatarSelectionGenerationRef.current += 1;
			setAvatarObj(suggestion as unknown as AvatarObject);
			setNewAvatarSource(suggestion.blob);
		},
		[setAvatarObj, setNewAvatarSource],
	);

	return (
		<Box display='flex' flexDirection='column' fontScale='p2m' color='default'>
			{t('Profile_picture')}
			<Box display='flex' flexDirection='row' marginBlockStart={4}>
				<UserAvatar
					size='x124'
					url={url}
					key={url}
					alt={t('__username__profile_picture', { username: currentUsername || 'user' })}
					username={currentUsername || ''}
					etag={etag}
					objectFit='contain'
					className={avatarClassName}
					onError={() => setAvatarUrlError(t('error-invalid-image-url'))}
				/>
				<Box display='flex' flexDirection='column' flexGrow='1' marginInlineStart={4}>
					<Box display='flex' flexDirection='row' marginBlockStart='none' paddingInlineStart={4} gap={8}>
						<Button square disabled={disabled} title={t('Accounts_SetDefaultAvatar')} onClick={clickReset}>
							<Avatar url={`/avatar/%40${useFullNameForDefaultAvatar ? name : username}`} />
						</Button>
						<IconButton icon='upload' variant='secondary' disabled={disabled} title={t('Upload')} onClick={clickUpload} />
						<UserAvatarSuggestions disabled={disabled} onSelectOne={handleSelectSuggestion} />
					</Box>
					<Box paddingInlineStart={4} marginBlockStart={12}>
						<Field>
							<FieldLabel>{t('Use_url_for_avatar')}</FieldLabel>
							<FieldRow>
								<TextInput
									placeholder={t('Use_url_for_avatar')}
									endAddonFlush
									endAddon={
										<IconButton
											icon='permalink'
											variant='secondary'
											size='small'
											disabled={!canAddUrl}
											title={t('Add_URL')}
											onClick={handleAddUrl}
										/>
									}
									disabled={disabled}
									value={avatarFromUrl}
									onChange={handleAvatarFromUrlChange}
									error={avatarUrlError}
									onKeyDown={(event): void => {
										if (event.key === 'Enter') {
											handleAddUrl();
										}
									}}
								/>
							</FieldRow>
							{avatarUrlError && <FieldError>{avatarUrlError}</FieldError>}
						</Field>
					</Box>
				</Box>
			</Box>
		</Box>
	);
}

export default UserAvatarEditor;

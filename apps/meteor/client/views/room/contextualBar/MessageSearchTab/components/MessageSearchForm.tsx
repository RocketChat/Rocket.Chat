import type { IMessageSearchProvider } from '@rocket.chat/core-typings';
import { Callout, Field, FieldHint, FieldLabel, Icon, Stack, Text, TextInput, ToggleSwitch } from '@rocket.chat/fuselage';
import { useDebouncedCallback, useStableCallback } from '@rocket.chat/fuselage-hooks';
import DOMPurify from 'dompurify';
import { useEffect, useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { getRoomTypeTranslation } from '../../../../../lib/getRoomTypeTranslation';
import { useRoom } from '../../../contexts/RoomContext';

export type MessageSearchFormProps = {
	provider: IMessageSearchProvider;
	onSearch: (params: { searchText: string; globalSearch: boolean }) => void;
	searchListId: string;
	isSuccess: boolean;
	/** True when the room's messages are searched in the local index of decrypted messages. */
	localSearch?: boolean;
	/** True when this computer cannot search encrypted messages, so the hint does not say that it does. */
	localIndexUnavailable?: boolean;
};

const MessageSearchForm = ({
	provider,
	onSearch,
	searchListId,
	isSuccess,
	localSearch = false,
	localIndexUnavailable = false,
}: MessageSearchFormProps) => {
	const { handleSubmit, register, setFocus, control } = useForm({
		defaultValues: {
			searchText: '',
			globalSearch: false,
		},
	});

	const room = useRoom();

	useEffect(() => {
		setFocus('searchText');
	}, [setFocus]);

	const debouncedOnSearch = useDebouncedCallback(useStableCallback(onSearch), 300);

	const submitHandler = handleSubmit(({ searchText, globalSearch }) => {
		debouncedOnSearch.cancel();
		onSearch({ searchText, globalSearch });
	});

	const searchText = useWatch({ control, name: 'searchText' });
	const globalSearch = useWatch({ control, name: 'globalSearch' });

	useEffect(() => {
		debouncedOnSearch({ searchText, globalSearch });
	}, [debouncedOnSearch, searchText, globalSearch]);

	const globalSearchEnabled = provider.settings.GlobalSearchEnabled;
	const globalSearchToggleId = useId();

	const { t } = useTranslation();

	return (
		<Stack is='form' gap='x12' grow onSubmit={submitHandler}>
			<Stack>
				<Field>
					<TextInput
						endAddon={<Icon name='magnifier' size='x20' />}
						placeholder={t('Search_Messages')}
						aria-label={t('Search_Messages')}
						aria-controls={isSuccess ? searchListId : undefined}
						autoComplete='off'
						{...register('searchText')}
					/>
					{!localSearch && provider.description && (
						<FieldHint dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t(provider.description)) }} />
					)}
					{localSearch && !localIndexUnavailable && <FieldHint>{t('E2E_Local_Search_Server_Hint')}</FieldHint>}
				</Field>
				{globalSearchEnabled && !localSearch && (
					<Field>
						<FieldLabel htmlFor={globalSearchToggleId}>{t('Global_Search')}</FieldLabel>
						<ToggleSwitch id={globalSearchToggleId} {...register('globalSearch')} />
					</Field>
				)}
			</Stack>
			{room.encrypted && !localSearch && (
				<Callout type='warning' icon='circle-exclamation'>
					<Text fontScale='p2b'>{t('Encrypted_RoomType', { roomType: getRoomTypeTranslation(room).toLowerCase() })}</Text>
					{t('Encrypted_content_cannot_be_searched')}
				</Callout>
			)}
		</Stack>
	);
};

export default MessageSearchForm;

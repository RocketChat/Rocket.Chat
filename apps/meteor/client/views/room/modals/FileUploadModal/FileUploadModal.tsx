import {
	Modal,
	Button,
	ModalHeader,
	ModalTitle,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
} from '@rocket.chat/fuselage';
import {
	TextInput,
	TextAreaInput,
	Field,
	FieldError,
	FieldRow,
	FieldLabel,
	FieldGroup,
	FieldDescription,
} from '@rocket.chat/fuselage-forms';
import { memo, useCallback, useId } from 'react';
import { Controller, useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { getMimeTypeFromFileName } from '../../../../../lib/mimeTypes';
import ModalBody from '../../../../components/ModalBody';
import { fileUploadIsValidContentType } from '../../../../lib/utils/restrictions';
import FilePreview from './FilePreview';
import FilePreviewFrame from './layout/FilePreviewFrame';

export type FileUploadModalProps = {
	onClose: () => void;
	onSubmit: (name: string, altText?: string) => void;
	file: File;
	/** Where to load the preview from when `file` holds no bytes. */
	previewUrl?: string;
	fileName: string;
	fileAltText?: string;
};

const FileUploadModal = ({ onClose, file, previewUrl, fileName, fileAltText = '', onSubmit }: FileUploadModalProps) => {
	const { t } = useTranslation();
	const fileUploadFormId = useId();
	const isImage = file.type.startsWith('image/');

	const { control, handleSubmit } = useForm({ mode: 'onBlur', defaultValues: { name: fileName, altText: fileAltText } });
	const { errors, isDirty, isSubmitting } = useFormState({ control });

	const validateFileName = useCallback(
		(fieldValue: string) => {
			const type = getMimeTypeFromFileName(fieldValue);
			if (fileUploadIsValidContentType(type)) {
				return undefined;
			}

			return t('FileUpload_MediaType_NotAccepted__type__', { type });
		},
		[t],
	);

	return (
		<Modal
			aria-labelledby={`${fileUploadFormId}-title`}
			onSubmit={handleSubmit(({ name, altText }) => onSubmit(name, altText?.trim()))}
			formId={fileUploadFormId}
		>
			<ModalHeader>
				<ModalTitle id={`${fileUploadFormId}-title`}>{t('FileUpload')}</ModalTitle>
				<ModalClose tabIndex={-1} onClick={onClose} />
			</ModalHeader>
			<ModalContent>
				<ModalBody>
					<FilePreviewFrame>
						<FilePreview file={file} url={previewUrl} altText={fileAltText} />
					</FilePreviewFrame>
					<FieldGroup>
						<Field>
							<FieldLabel>{t('Upload_file_name')}</FieldLabel>
							<FieldRow>
								<Controller
									name='name'
									control={control}
									rules={{
										required: t('error-the-field-is-required', { field: t('Upload_file_name') }),
										validate: validateFileName,
									}}
									render={({ field }) => <TextInput {...field} error={errors.name?.message} aria-required='true' />}
								/>
							</FieldRow>
							{errors.name && <FieldError>{errors.name.message}</FieldError>}
						</Field>
						{isImage && (
							<Field>
								<FieldLabel>{t('Alternative_text')}</FieldLabel>
								<FieldDescription>{t('Alt_text_description')}</FieldDescription>
								<FieldRow>
									<Controller name='altText' control={control} render={({ field }) => <TextAreaInput {...field} />} />
								</FieldRow>
							</Field>
						)}
					</FieldGroup>
				</ModalBody>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers>
					<Button variant='secondary' onClick={onClose}>
						{t('Cancel')}
					</Button>
					<Button variant='primary' type='submit' disabled={!isDirty} loading={isSubmitting}>
						{t('Update')}
					</Button>
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default memo(FileUploadModal);

import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { isLocalFileUrl } from '../../../../../lib/utils/isLocalFileUrl';
import Action from '../../Action';

export type AttachmentDownloadBaseProps = Omit<ComponentProps<typeof Action>, 'icon'> & { title?: string | undefined; href: string };

const AttachmentDownloadBase = ({ title, href, disabled, ...props }: AttachmentDownloadBaseProps) => {
	const { t } = useTranslation();

	return (
		<Action
			icon='cloud-arrow-down'
			href={isLocalFileUrl(href) ? href : `${href}?download`}
			title={disabled ? t('Download_Disabled') : t('Download')}
			is='a'
			target='_blank'
			rel='noopener noreferrer'
			download={title}
			disabled={disabled}
			{...props}
		/>
	);
};

export default AttachmentDownloadBase;

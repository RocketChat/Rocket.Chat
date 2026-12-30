import { MessageGenericPreview } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import MessageCollapsible from '../../MessageCollapsible';
import OEmbedPreviewContent from './OEmbedPreviewContent';
import type { OEmbedPreviewMetadata } from './OEmbedPreviewMetadata';

export type OEmbedCollapsibleProps = { children?: ReactNode } & OEmbedPreviewMetadata;

const OEmbedCollapsible = ({ children, collapseKey, ...props }: OEmbedCollapsibleProps) => {
	const { t } = useTranslation();

	return (
		<MessageCollapsible title={t('Link_Preview')} collapseKey={collapseKey}>
			<MessageGenericPreview>
				{children}
				<OEmbedPreviewContent {...props} />
			</MessageGenericPreview>
		</MessageCollapsible>
	);
};

export default OEmbedCollapsible;

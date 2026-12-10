import { FieldLabel, Tag } from '@rocket.chat/fuselage';
import { useHasLicenseModule } from '@rocket.chat/ui-client';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import LabelWithTag from '../../../components/LabelWithTag';

export type AppearanceFieldLabelProps = ComponentProps<typeof FieldLabel> & {
	premium?: boolean;
	children: string;
};

const AppearanceFieldLabel = ({ children, premium = false, ...props }: AppearanceFieldLabelProps) => {
	const { t } = useTranslation();
	const { data: hasLicense = false } = useHasLicenseModule('livechat-enterprise');
	const shouldDisableEnterprise = premium && !hasLicense;

	if (!shouldDisableEnterprise) {
		return <FieldLabel {...props}>{children}</FieldLabel>;
	}

	return (
		<FieldLabel {...props}>
			<LabelWithTag>
				{children}
				<Tag variant='featured'>{t('Premium')}</Tag>
			</LabelWithTag>
		</FieldLabel>
	);
};

export default AppearanceFieldLabel;

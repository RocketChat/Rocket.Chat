import { BackgroundLayer } from '@rocket.chat/layout';
import type { SubmitHandler } from 'react-hook-form';

import FormPageLayout from '../../common/FormPageLayout.js';
import RegisterOfflineForm from '../../forms/RegisterOfflineForm/index.js';
import type { RegisterOfflinePayload } from '../../forms/RegisterOfflineForm/RegisterOfflineForm.js';
import type { FormPageLayoutStyleProps } from '../../Types/index.js';

export type RegisterOfflinePageProps = {
	termsHref: string;
	policyHref: string;
	clientKey: string;
	onSubmit: SubmitHandler<RegisterOfflinePayload>;
	onCopySecurityCode: () => void;
	onBackButtonClick: () => void;
};

const pageLayoutStyleProps: FormPageLayoutStyleProps = {
	justifyContent: 'center',
};

const RegisterOfflinePage = (props: RegisterOfflinePageProps) => (
	<BackgroundLayer>
		<FormPageLayout styleProps={pageLayoutStyleProps}>
			<RegisterOfflineForm {...props} />
		</FormPageLayout>
	</BackgroundLayer>
);

export default RegisterOfflinePage;

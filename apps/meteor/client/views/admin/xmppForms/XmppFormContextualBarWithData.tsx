import {
	ContextualbarClose,
	ContextualbarHeader,
	ContextualbarSkeletonBody,
	ContextualbarTitle,
	GenericError,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import XmppFormContextualBar from './XmppFormContextualBar';
import { xmppFormsQueryKeys } from '../../../lib/queryKeys';

export type XmppFormContextualBarWithDataProps = {
	formId: string;
	onClose: () => void;
};

const XmppFormContextualBarWithData = ({ formId, onClose }: XmppFormContextualBarWithDataProps) => {
	const { t } = useTranslation();
	const getForm = useEndpoint('GET', '/v1/xmpp/forms.info');
	const { data, isLoading, isError, refetch } = useQuery({
		queryKey: xmppFormsQueryKeys.form(formId),
		queryFn: () => getForm({ formId }),
		staleTime: 0,
	});

	if (isLoading) {
		return <ContextualbarSkeletonBody />;
	}

	if (isError || !data) {
		return (
			<>
				<ContextualbarHeader>
					<ContextualbarTitle>{t('XMPP_Form_Edit')}</ContextualbarTitle>
					<ContextualbarClose onClick={onClose} />
				</ContextualbarHeader>
				<GenericError buttonAction={() => void refetch()} buttonTitle={t('Retry')} />
			</>
		);
	}

	return <XmppFormContextualBar form={data.form} onClose={onClose} />;
};

export default XmppFormContextualBarWithData;

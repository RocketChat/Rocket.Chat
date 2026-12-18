import { useTranslation } from 'react-i18next';

import type { WindowFailure } from '../lib/windowFailures.js';
import { windowFailures } from '../lib/windowFailures.js';
import ConferenceStatePage from './ConferenceStatePage.js';

export type ConferenceFailurePageProps = {
	failure: WindowFailure;
	/** Left out where the window has nothing to try again. */
	onRetry?: () => void;
	onClose: () => void;
};

/** The call window with no call to show: what happened, and the ways on from here. */
const ConferenceFailurePage = ({ failure, onRetry, onClose }: ConferenceFailurePageProps) => {
	const { t } = useTranslation();
	const { icon, variation, title, subtitle, retry } = windowFailures[failure];

	const close = { label: t('Close'), onClick: onClose };
	const tryAgain = retry && onRetry ? { label: t(retry), onClick: onRetry } : undefined;

	return (
		<ConferenceStatePage
			icon={icon}
			variation={variation}
			title={t(title)}
			subtitle={subtitle && t(subtitle)}
			action={tryAgain ?? close}
			secondaryAction={tryAgain && close}
		/>
	);
};

export default ConferenceFailurePage;

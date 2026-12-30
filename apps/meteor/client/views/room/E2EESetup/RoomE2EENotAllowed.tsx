import { Button, States, StatesAction, StatesActions, StatesIcon, StatesLink, StatesSubtitle, StatesTitle } from '@rocket.chat/fuselage';
import type { Keys as IconName } from '@rocket.chat/icons';
import { links } from '@rocket.chat/ui-client';
import { useRouter } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RoomStateFrame from '../layout/RoomStateFrame';

const DOCS_URL = links.go.e2eeGuide;

export type RoomE2EENotAllowedProps = {
	title: string;
	subTitle: string;
	action?: () => void;
	btnText?: string;
	icon: IconName;
};

const RoomE2EENotAllowed = ({ title, subTitle, action, btnText, icon }: RoomE2EENotAllowedProps) => {
	const router = useRouter();
	const { t } = useTranslation();
	const handleGoHomeClick = () => {
		router.navigate('/home');
	};

	return (
		<RoomStateFrame>
			<States>
				<StatesIcon name={icon} variation='primary' />
				<StatesTitle>{title}</StatesTitle>
				<StatesSubtitle>{subTitle}</StatesSubtitle>
				{action && (
					<StatesActions>
						<Button variant='secondary' role='link' onClick={handleGoHomeClick}>
							{t('Back_to_home')}
						</Button>
						<StatesAction variant='primary' onClick={action} role='button'>
							{btnText}
						</StatesAction>
					</StatesActions>
				)}
				<StatesLink target='_blank' href={DOCS_URL}>
					{t('Learn_more_about_E2EE')}
				</StatesLink>
			</States>
		</RoomStateFrame>
	);
};

export default RoomE2EENotAllowed;

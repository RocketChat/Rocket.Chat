import { States, StatesIcon, StatesTitle, StatesSubtitle, StatesActions, StatesAction } from '@rocket.chat/fuselage';
import type { Keys as IconName } from '@rocket.chat/icons';
import { Page, PageHeader, PageContent } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

type ConferenceStateAction = { label: string; onClick: () => void };

type ConferenceStatePageProps = {
	icon: IconName;
	/** `warning` where the call is still there to go back to. */
	variation?: 'warning' | 'danger';
	title: string;
	subtitle?: ReactNode;
	/** What the user can do about it, if anything. A state with nothing on offer simply says what happened. */
	action?: ConferenceStateAction;
	/** The way out, offered beside an action that keeps the reader here. */
	secondaryAction?: ConferenceStateAction;
};

/**
 * A conference window that can't show a call — no such call, or not this user's to see.
 *
 * The window is all the user has: there is no sidebar to go back to and no room behind it, so the page has to
 * say what happened and carry whatever way out it has. It keeps the conference's own header so the window
 * still reads as the call it was opened for.
 */
const ConferenceStatePage = ({ icon, variation = 'danger', title, subtitle, action, secondaryAction }: ConferenceStatePageProps) => {
	const { t } = useTranslation();

	return (
		<Page background='tint'>
			<PageHeader title={t('Video_Conference')} />
			<PageContent display='flex' alignItems='center' justifyContent='center'>
				<States>
					<StatesIcon name={icon} variation={variation} />
					<StatesTitle>{title}</StatesTitle>
					{subtitle && <StatesSubtitle>{subtitle}</StatesSubtitle>}
					{(action || secondaryAction) && (
						<StatesActions>
							{action && <StatesAction onClick={action.onClick}>{action.label}</StatesAction>}
							{secondaryAction && (
								<StatesAction variant='secondary' onClick={secondaryAction.onClick}>
									{secondaryAction.label}
								</StatesAction>
							)}
						</StatesActions>
					)}
				</States>
			</PageContent>
		</Page>
	);
};

export default ConferenceStatePage;

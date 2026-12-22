import type { ICalendarEvent, Serialized } from '@rocket.chat/core-typings';
import { Button, Item, ItemActions, ItemContent, ItemDescription, ItemLink, ItemTitle } from '@rocket.chat/fuselage';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useOutlookOpenCall } from '../hooks/useOutlookOpenCall';
import OutlookCalendarEventModal from '../OutlookCalendarEventModal';

export type OutlookEventItemProps = Serialized<ICalendarEvent>;

const OutlookEventItem = ({ subject, description, startTime, meetingUrl }: OutlookEventItemProps) => {
	const { t } = useTranslation();
	const setModal = useSetModal();
	const formatDateAndTime = useFormatDateAndTime();
	const openCall = useOutlookOpenCall(meetingUrl);

	const handleOpenEvent = () => {
		setModal(
			<OutlookCalendarEventModal
				onClose={() => setModal(null)}
				onCancel={() => setModal(null)}
				subject={subject}
				meetingUrl={meetingUrl}
				description={description}
			/>,
		);
	};

	return (
		<Item inset='lg' interactive>
			<ItemContent>
				<ItemTitle>
					<ItemLink is='button' onClick={handleOpenEvent}>
						{subject}
					</ItemLink>
				</ItemTitle>
				<ItemDescription>{formatDateAndTime(startTime)}</ItemDescription>
			</ItemContent>
			{meetingUrl && (
				<ItemActions>
					<Button onClick={openCall} size='small'>
						{t('Join')}
					</Button>
				</ItemActions>
			)}
		</Item>
	);
};

export default OutlookEventItem;

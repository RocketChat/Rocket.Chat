import type { IOmnichannelRoom } from '@rocket.chat/core-typings';
import { Stack, Text } from '@rocket.chat/fuselage';
import { InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import { OmnichannelRoomIcon } from '../../../../components/RoomIcon/OmnichannelRoomIcon';
import Info from '../../components/Info';
import { useOmnichannelSource } from '../../hooks/useOmnichannelSource';

export type SourceFieldProps = {
	room: IOmnichannelRoom;
};

const SourceField = ({ room }: SourceFieldProps) => {
	const { t } = useTranslation();
	const { getSourceName } = useOmnichannelSource();

	const defaultTypesVisitorData: {
		widget: string | undefined;
		email: string | undefined;
		sms: string;
		app: string;
		api: string;
		other: string;
	} = {
		widget: '',
		email: room?.source.id,
		sms: t('External'),
		app: room.source.label || t('External'),
		api: room.source.label || t('External'),
		other: t('External'),
	};

	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Channel')}</InfoPanelLabel>
			<Info>
				<Stack direction='row' align='center' gap='x8'>
					<OmnichannelRoomIcon source={room.source} status={room.v.status} size='x24' />
					<Text fontScale='p2m' color='default'>
						{getSourceName(room.source)}
					</Text>
					{defaultTypesVisitorData[room.source.type]}
				</Stack>
			</Info>
		</InfoPanelField>
	);
};

export default SourceField;

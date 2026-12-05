import type { ForwardedRef } from 'react';
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';

import RoomListWrapper from '../RoomList/RoomListWrapper';
import type { RoomListWrapperProps } from '../RoomList/RoomListWrapper';

const TeamsListWrapper = forwardRef(function TeamsListWrapper(props: RoomListWrapperProps, ref: ForwardedRef<HTMLDivElement>) {
	const { t } = useTranslation();

	return <RoomListWrapper {...props} aria-label={t('Teams')} data-testid='teams-list' ref={ref} />;
});

export default TeamsListWrapper;

import type { ForwardedRef } from 'react';
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';

import RoomListWrapper from '../RoomList/RoomListWrapper';
import type { RoomListWrapperProps } from '../RoomList/RoomListWrapper';

const DraftsListWrapper = forwardRef(function DraftsListWrapper(props: RoomListWrapperProps, ref: ForwardedRef<HTMLDivElement>) {
	const { t } = useTranslation();

	return <RoomListWrapper {...props} aria-label={t('Drafts')} data-testid='drafts-list' ref={ref} />;
});

export default DraftsListWrapper;

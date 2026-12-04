import { GenericModal, imperativeModal, useShortcut } from '@rocket.chat/ui-client';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useClearUnreadAllMessagesMutation } from './useClearUnreadAllMessagesMutation';

export const useEscapeKeyStroke = () => {
	const dispatchToastMessage = useToastMessageDispatch();
	const { t } = useTranslation();

	const clearUnreadAllMessagesMutation = useClearUnreadAllMessagesMutation({
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: error });
		},
		onMutate: () => {
			imperativeModal.close();
		},
	});

	const handler = (event: KeyboardEvent) => {
		event.preventDefault();
		event.stopPropagation();

		imperativeModal.open({
			component: GenericModal,
			props: {
				children: t('Are_you_sure_you_want_to_clear_all_unread_messages'),
				variant: 'warning',
				title: t('Clear_all_unreads_question'),
				confirmText: t('Yes_clear_all'),
				onClose: imperativeModal.close,
				onCancel: imperativeModal.close,
				onConfirm: clearUnreadAllMessagesMutation.mutate,
			},
		});
	};

	const options = { descriptionKey: 'Keyboard_Shortcuts_Mark_all_as_read', category: 'General', ignoreInputs: false };
	useShortcut('Shift+Escape', handler, options);
	useShortcut('Control+Escape', handler, options);
};

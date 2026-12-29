import { GenericMenu } from '@rocket.chat/ui-client';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import { useExternalLink } from '../../../../../hooks/useExternalLink';
import type { ComposerEditor } from '../../../../../lib/chats/ChatAPI';
import { isLinePrefixButton, isPromptButton, type FormattingButton } from '../../../../../lib/messageBoxFormatting';
import { toggleLinePrefix } from '../../../../../lib/toggleLinePrefix';

export type FormattingToolbarDropdownProps = {
	composer: ComposerEditor;
	items: readonly FormattingButton[];
	disabled: boolean;
};

const FormattingToolbarDropdown = ({ composer, items, disabled }: FormattingToolbarDropdownProps) => {
	const { t } = useTranslation();
	const openExternalLink = useExternalLink();

	const formattingItems: GenericMenuItemProps[] = items.map((formatter) => {
		const handleFormattingAction = () => {
			if (isPromptButton(formatter)) {
				return formatter.prompt(composer);
			}
			if (isLinePrefixButton(formatter)) {
				return toggleLinePrefix(composer, formatter.linePrefix);
			}
			if ('link' in formatter) {
				openExternalLink(formatter.link);
				return;
			}
			composer.wrapSelection(formatter.pattern);
		};

		return {
			id: `formatter-${formatter.label}`,
			content: t(formatter.label),
			icon: 'icon' in formatter ? formatter.icon : 'link',
			onClick: () => handleFormattingAction(),
		};
	});

	const sections = [{ title: t('Message_Formatting_toolbox'), items: formattingItems }];

	return <GenericMenu title={t('Message_Formatting_toolbox')} disabled={disabled} detached icon='meatballs' sections={sections} />;
};

export default FormattingToolbarDropdown;

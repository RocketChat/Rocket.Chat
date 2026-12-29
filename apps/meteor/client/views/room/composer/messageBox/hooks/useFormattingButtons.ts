import { useSetting } from '@rocket.chat/ui-contexts';

import type { FormattingButton } from '../../../../../lib/messageBoxFormatting';
import { formattingButtons, katexButton } from '../../../../../lib/messageBoxFormatting';

const formattingButtonsWithKatex: readonly FormattingButton[] = [...formattingButtons, katexButton];

export const useFormattingButtons = (): readonly FormattingButton[] =>
	useSetting('Katex_Enabled', true) ? formattingButtonsWithKatex : formattingButtons;

import type { ReactNode } from 'react';

import * as FormPageLayout from '../../components/FormPageLayout/FormPageLayout.styles.js';
import { useDarkMode } from '../../DarkModeProvider.js';

export const HorizontalWizardTextHighlight = (props: { children: ReactNode }) => {
	const isDark = useDarkMode();
	return <FormPageLayout.TitleHighlight {...props} isDark={isDark} />;
};

export default HorizontalWizardTextHighlight;

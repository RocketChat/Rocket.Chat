import { useSetting } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';

import RichContent from '../../components/RichContent';
import type { RichContentProps } from '../../components/RichContent';

const CustomHomePageContent = (props: Omit<RichContentProps, 'children' | 'dangerouslySetInnerHTML'>) => {
	const body = useSetting('Layout_Home_Body', '');

	const dangerous = useMemo(() => ({ __html: body }), [body]);

	return <RichContent dangerouslySetInnerHTML={dangerous} {...props} />;
};

export default CustomHomePageContent;

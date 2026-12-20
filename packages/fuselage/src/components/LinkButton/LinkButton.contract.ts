import type { ReactNode } from 'react';

import type { ActionContract } from '../../types/Attributes.contract';

export type LinkButtonContract = ActionContract & {
	children?: ReactNode;
	disabled?: boolean;
};

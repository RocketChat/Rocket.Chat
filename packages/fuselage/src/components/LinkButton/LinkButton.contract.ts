import type { ReactNode } from 'react';

import type { ActionContract } from '../../types/Attributes.contract.js';

export type LinkButtonContract = ActionContract & {
	children?: ReactNode;
	disabled?: boolean;
};

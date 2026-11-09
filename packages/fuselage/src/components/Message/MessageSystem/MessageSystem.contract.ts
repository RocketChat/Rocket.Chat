import type { AriaAttributes } from 'react';

import type { ContainerContract } from '../../../types/Container.contract.js';

export type MessageSystemBodyContract = ContainerContract &
	/** Names what the body is to a screen reader, as a system message body read as a document. */
	Pick<AriaAttributes, 'aria-roledescription'>;

import { memo } from 'react';

import InquireSidePanelItem from './omnichannel/InquireSidePanelItem';
import { createSidePanel } from './SidePanelInternal';

const SidePanelInquiry = createSidePanel(InquireSidePanelItem);

export default memo(SidePanelInquiry);

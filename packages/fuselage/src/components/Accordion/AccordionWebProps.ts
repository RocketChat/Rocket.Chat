import type { WebProps } from '../../types/WebAttributes';
import type { AccordionItemContract } from './Accordion.contract';

// Kept out of the frame modules: they name no DOM type
export type AccordionItemWebProps = WebProps<AccordionItemContract, HTMLElement>;

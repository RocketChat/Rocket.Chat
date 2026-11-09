import type { WebProps } from '../../types/WebAttributes.js';
import type { AccordionItemContract } from './Accordion.contract.js';

// Kept out of the frame modules: they name no DOM type
export type AccordionItemWebProps = WebProps<AccordionItemContract, HTMLElement>;

import type { AccordionItemContract } from './Accordion.contract.js';
import type { WebProps } from '../../types/WebAttributes.js';

// Kept out of the frame modules: they name no DOM type
export type AccordionItemWebProps = WebProps<AccordionItemContract, HTMLElement>;

import type { PaginationContract } from './Pagination.contract.js';
import type { WebPressAlias, WebProps } from '../../types/WebAttributes.js';

export type PaginationWebProps = WebProps<PaginationContract, HTMLElement> & WebPressAlias<HTMLElement> & { title?: string };

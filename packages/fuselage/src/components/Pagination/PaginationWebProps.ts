import type { WebPressAlias, WebProps } from '../../types/WebAttributes.js';
import type { PaginationContract } from './Pagination.contract.js';

export type PaginationWebProps = WebProps<PaginationContract, HTMLElement> & WebPressAlias<HTMLElement> & { title?: string };

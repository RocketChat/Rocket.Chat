import type { WebPressAlias, WebProps } from '../../types/WebAttributes';
import type { PaginationContract } from './Pagination.contract';

export type PaginationWebProps = WebProps<PaginationContract, HTMLElement> & WebPressAlias<HTMLElement> & { title?: string };

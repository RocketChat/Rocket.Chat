import type { IServiceContext } from '../types/ServiceClass.js';
import { AsyncContextStore } from './ContextStore.js';

export const asyncLocalStorage = new AsyncContextStore<IServiceContext>();

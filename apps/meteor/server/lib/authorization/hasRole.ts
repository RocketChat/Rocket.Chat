import type { IRole, ISubscription } from '@rocket.chat/core-typings';

export const subscriptionHasRole = (sub: ISubscription, role: IRole['_id']): boolean | undefined => sub.roles?.includes(role);

import type { Serialized } from '@rocket.chat/core-typings';

/** A fixture as an endpoint returns it over the wire. */
export const serialize = <T>(value: T): Serialized<T> => JSON.parse(JSON.stringify(value)) as Serialized<T>;

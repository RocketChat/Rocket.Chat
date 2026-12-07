import { Random } from '@rocket.chat/random';

export const createRandomId = () => Random.id();

export const createToken = () => Random.hexString(64);

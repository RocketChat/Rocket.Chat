import { LocalAttributeStore } from './LocalAttributeStore';

/**
 * The attribute store while a security policy is active under the local PDP. Its definitions are generated from the
 * policy and read like local ones, but no one edits them by hand: to the rest of ABAC it is not the local store.
 */
export class SpifAttributeStore extends LocalAttributeStore {}

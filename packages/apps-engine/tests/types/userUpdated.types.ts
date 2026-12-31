/**
 * Type-level tests for the `IPostUserUpdated` event interface.
 *
 * Nothing here runs. `yarn typecheck` compiles this file, and fails if an app
 * that implements the update hook stops satisfying `IPostUserUpdated`, or if
 * an app with only the creation hook starts satisfying it.
 */

import type { AppMethod } from '../../src/definition/metadata';
import type { IPostUserCreated, IPostUserUpdated } from '../../src/definition/users';

type Assert<T extends true> = T;
/** Wrapped in tuples so a union on either side is compared whole, not member by member. */
type AssignableTo<A, B> = [A] extends [B] ? true : false;
type Not<T extends boolean> = T extends true ? false : true;

type UserCreatedHandler = { [AppMethod.EXECUTE_POST_USER_CREATED]: () => Promise<void> };
type UserUpdatedHandler = { [AppMethod.EXECUTE_POST_USER_UPDATED]: () => Promise<void> };

/** The runtime calls `executePostUserUpdated`, so that is the method the interface must ask for. */
export type UpdatedHandlerIsAnUpdateListener = Assert<AssignableTo<UserUpdatedHandler, IPostUserUpdated>>;

export type CreatedHandlerIsNotAnUpdateListener = Assert<Not<AssignableTo<UserCreatedHandler, IPostUserUpdated>>>;

export type UpdatedHandlerIsNotACreateListener = Assert<Not<AssignableTo<UserUpdatedHandler, IPostUserCreated>>>;

import type { IUserSession, IUserSessionConnection } from '@rocket.chat/core-typings';
import type { FindCursor, Document } from 'mongodb';

import type { IBaseModel } from './IBaseModel';
import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';

export interface IUsersSessionsModel extends IBaseModel<IUserSession> {
	updateConnectionStatusById(uid: string, connectionId: string, status: string): ReturnType<IBaseModel<IUserSession>['updateOne']>;
	removeConnectionsFromInstanceId(instanceId: string): ReturnType<IBaseModel<IUserSession>['updateMany']>;
	removeConnectionById(uid: string, connectionId: string): ReturnType<IBaseModel<IUserSession>['updateOne']>;
	findByInstanceId(instanceId: string): FindCursor<IUserSession>;
	refreshConnectionById(uid: string, connectionId: string): ReturnType<IBaseModel<IUserSession>['updateOne']>;
	addConnectionById(userId: string, { id, instanceId, status }: Pick<IUserSessionConnection, 'id' | 'instanceId' | 'status'>): Promise<boolean>;
	findByOtherInstanceIds<T extends Document = IUserSession, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		instanceIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	removeConnectionsFromOtherInstanceIds(instanceIds: string[]): ReturnType<IBaseModel<IUserSession>['updateMany']>;
}

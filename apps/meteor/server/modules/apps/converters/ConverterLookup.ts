import type {
	IAppContactsConverter,
	IAppDepartmentsConverter,
	IAppRoomsConverter,
	IAppUsersConverter,
	IAppVisitorsConverter,
} from '@rocket.chat/apps';

export type LookupConverters = {
	contacts: Pick<IAppContactsConverter, 'convertById'>;
	departments: Pick<IAppDepartmentsConverter, 'convertById'>;
	rooms: Pick<IAppRoomsConverter, 'convertById'>;
	users: Pick<IAppUsersConverter, 'convertById' | 'convertToApp'>;
	visitors: Pick<IAppVisitorsConverter, 'convertById'>;
};

export type ConverterLookup<K extends keyof LookupConverters = keyof LookupConverters> = {
	getConverters(): { get<T extends K>(key: T): LookupConverters[T] };
};

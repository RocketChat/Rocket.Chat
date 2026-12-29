import type {
	ContactFolderListing,
	DateRange,
	EventPage,
	ExchangeContact,
	ExchangeContactPhoto,
	Page,
	ExchangeProviderId,
	ExchangeProviderCapabilities,
} from './types.js';

export interface IExchangeProvider {
	readonly id: ExchangeProviderId;
	readonly capabilities: ExchangeProviderCapabilities;

	testConnection(): Promise<void>;

	/** Closes the connections a provider keeps open, once it is replaced or turned off. Any call after it fails. */
	cleanup?(): void;

	/** `timeWindow` bounds the range, `cursor` is an opaque continuation/delta token, omitted for an initial sync. */
	listEvents(mailbox: string, timeWindow: DateRange, cursor?: string): Promise<EventPage>;

	listContactFolders(mailbox: string): Promise<ContactFolderListing>;

	/** Per folder, because both providers scope the contact delta token to one. */
	listContacts(mailbox: string, folderId: string, cursor?: string): Promise<Page<ExchangeContact>>;

	/** Streamed, because a folder's worth of images held at once runs to hundreds of megabytes. */
	getContactPhotos(mailbox: string, folderId: string, externalIds: string[]): AsyncIterable<ExchangeContactPhoto>;
}

import fs from 'node:fs';

import type { IImport } from '@rocket.chat/core-typings';

import { Importer, ProgressStep, ImporterWebsocket } from '..';
import type { ConverterOptions } from '../classes/ImportDataConverter';
import type { ImporterProgress } from '../classes/ImporterProgress';
import { parse } from '../csvParser';
import type { ImporterInfo } from '../definitions/ImporterInfo';
import { addParsedContacts } from './addParsedContacts';

export class ContactImporter extends Importer {
	private csvParser: (csv: string) => string[][];

	constructor(info: ImporterInfo, importRecord: IImport, converterOptions: ConverterOptions = {}) {
		super(info, importRecord, converterOptions);

		this.csvParser = (csv) => parse(csv, { bom: true });
	}

	override async prepareUsingLocalFile(fullFilePath: string): Promise<ImporterProgress> {
		this.logger.debug('start preparing import operation');
		await this.converter.clearImportData();

		ImporterWebsocket.progressUpdated({ rate: 0 });

		await super.updateProgress(ProgressStep.PREPARING_CONTACTS);
		// Reading the whole file at once for compatibility with the code written for the other importers
		// We can change this to a stream once we improve the rest of the importer classes
		const fileContents = fs.readFileSync(fullFilePath, { encoding: 'utf8' });
		if (!fileContents || typeof fileContents !== 'string') {
			throw new Error('Failed to load file contents.');
		}

		const parsedContacts = this.csvParser(fileContents);
		const contactsCount = await addParsedContacts.call(this.converter, parsedContacts);

		if (contactsCount === 0) {
			this.logger.error('No contacts found in the import file.');
			await super.updateProgress(ProgressStep.ERROR);
		} else {
			await super.updateRecord({ 'count.contacts': contactsCount, 'count.total': contactsCount });
			ImporterWebsocket.progressUpdated({ rate: 100 });
		}

		return super.getProgress();
	}
}

import type { Locator, Page } from '@playwright/test';

import { FlexTab } from './flextab';

type LinkAction = 'Copy link' | 'Edit' | 'Delete';

/** A room's calls panel, with its conference links and its call history, and the dialogs its links open. */
export class CallsFlexTab extends FlexTab {
	constructor(private readonly page: Page) {
		super(page.getByRole('dialog', { name: 'Calls', exact: true }));
	}

	get btnLinksTab(): Locator {
		return this.root.getByRole('tab', { name: 'Links', exact: true });
	}

	get btnHistoryTab(): Locator {
		return this.root.getByRole('tab', { name: 'History', exact: true });
	}

	get textNoHistory(): Locator {
		return this.root.getByText('No history', { exact: true });
	}

	get textNoConferenceLinks(): Locator {
		return this.root.getByText('No conference links', { exact: true });
	}

	private get selectLinkList(): Locator {
		return this.root.getByRole('list', { name: 'Conference links', exact: true });
	}

	/** A link's row, by its title, whether or not a conference runs from it. */
	getBtnLink(title: string): Locator {
		return this.selectLinkList.getByRole('button', { name: title, exact: true });
	}

	private getLinkRow(title: string): Locator {
		return this.selectLinkList.getByRole('listitem').filter({ has: this.getBtnLink(title) });
	}

	getTextOngoing(title: string): Locator {
		return this.getLinkRow(title).getByText('Ongoing', { exact: true });
	}

	/** An action of a link's row, which shows while the row is hovered, holds focus, or on a touch screen. */
	getBtnLinkAction(title: string, action: LinkAction): Locator {
		return this.getLinkRow(title).getByRole('button', { name: action, exact: true });
	}

	/** Uses an action of a link's row, by tap where the test runs on a touch screen. */
	async useLinkAction(title: string, action: LinkAction, { tap = false } = {}): Promise<void> {
		await this.getLinkRow(title).hover();
		await (tap ? this.getBtnLinkAction(title, action).tap() : this.getBtnLinkAction(title, action).click());
	}

	get btnCreateLink(): Locator {
		return this.root.getByRole('button', { name: 'Create link', exact: true });
	}

	private get textCreateLinkDialog(): Locator {
		return this.page.getByRole('dialog', { name: 'Create link', exact: true });
	}

	private get textRenameLinkDialog(): Locator {
		return this.page.getByRole('dialog', { name: 'Rename link', exact: true });
	}

	private get textDeleteLinkDialog(): Locator {
		return this.page.getByRole('dialog', { name: 'Delete link', exact: true });
	}

	get textCreateLinkTitle(): Locator {
		return this.textCreateLinkDialog.getByText('Create link', { exact: true });
	}

	get textRenameLinkTitle(): Locator {
		return this.textRenameLinkDialog.getByText('Rename link', { exact: true });
	}

	get textDeleteLinkTitle(): Locator {
		return this.textDeleteLinkDialog.getByText('Delete link', { exact: true });
	}

	/** The link name field of whichever of the create and rename dialogs is open. */
	get inputLinkName(): Locator {
		return this.textCreateLinkDialog.or(this.textRenameLinkDialog).getByRole('textbox', { name: 'Link name' });
	}

	get textRenameHint(): Locator {
		return this.textRenameLinkDialog.getByText(
			"The link's address changes with its name. Share the new address with anyone who used the old one.",
			{ exact: true },
		);
	}

	getTextDeleteLink(title: string): Locator {
		return this.textDeleteLinkDialog.getByText(`Delete ${title}?`);
	}

	get btnCreate(): Locator {
		return this.textCreateLinkDialog.getByRole('button', { name: 'Create', exact: true });
	}

	get btnCancelCreate(): Locator {
		return this.textCreateLinkDialog.getByRole('button', { name: 'Cancel', exact: true });
	}

	get btnRename(): Locator {
		return this.textRenameLinkDialog.getByRole('button', { name: 'Rename', exact: true });
	}

	get btnConfirmDelete(): Locator {
		return this.textDeleteLinkDialog.getByRole('button', { name: 'Delete', exact: true });
	}
}

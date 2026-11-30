// How the add-in behaves: everything that happens on the page, built on `window.RocketChatAddIn`.
// This is the default for the workspace's "Behavior Script" setting; a workspace may replace it entirely.
(() => {
	const addIn = window.RocketChatAddIn;
	const { strings } = addIn;

	const elements = {
		status: () => document.getElementById('status'),
		form: () => document.getElementById('form'),
		profile: () => document.getElementById('profile'),
		noParticipants: () => document.getElementById('no-participants'),
		participantList: () => document.getElementById('participant-list'),
		confirm: () => document.getElementById('confirm'),
	};

	// Keyed by lower-cased address, so a choice survives the attendee list being read again.
	const hostChoices = new Map();
	let listedAttendees = null;
	let lastRefresh = 0;

	const setStatus = (text, tone) => {
		const status = elements.status();
		status.textContent = text || '';
		status.dataset.tone = tone || '';
	};

	const applyStrings = () => {
		for (const element of document.querySelectorAll('[data-string]')) {
			element.textContent = strings[element.dataset.string] || '';
		}
	};

	/** Everyone invited but the organizer, who hosts anyway, each address once. */
	const getAttendees = async (organizer) => {
		const seen = new Set([organizer.toLowerCase()]);

		return (await addIn.getInviteeEmails()).filter((email) => {
			const key = email.toLowerCase();
			if (seen.has(key)) {
				return false;
			}

			seen.add(key);
			return true;
		});
	};

	const renderProfiles = (profiles) => {
		const select = elements.profile();
		select.replaceChildren(
			...profiles.map(({ id, name }) => {
				const option = document.createElement('option');
				option.value = id;
				option.textContent = name;
				return option;
			}),
		);
	};

	const renderParticipant = ({ email, name }) => {
		const key = email.toLowerCase();

		const item = document.createElement('li');
		item.className = 'participant';

		const details = document.createElement('span');
		details.className = 'participant-details';

		const nameElement = document.createElement('span');
		nameElement.className = 'participant-name';
		nameElement.textContent = name;

		const emailElement = document.createElement('span');
		emailElement.className = 'participant-email';
		emailElement.textContent = email;

		details.append(nameElement, emailElement);

		const hostOption = document.createElement('label');
		hostOption.className = 'host-option';

		const checkbox = document.createElement('input');
		checkbox.type = 'checkbox';
		checkbox.checked = Boolean(hostChoices.get(key));
		checkbox.addEventListener('change', () => hostChoices.set(key, checkbox.checked));

		const hostLabel = document.createElement('span');
		hostLabel.textContent = strings.host;

		hostOption.append(checkbox, hostLabel);
		item.append(details, hostOption);

		return item;
	};

	const renderParticipants = (participants) => {
		elements.participantList().replaceChildren(...participants.map(renderParticipant));
		elements.noParticipants().hidden = participants.length > 0;
	};

	/**
	 * Lists the attendees who have accounts, asking the workspace only when the attendees changed. Office.js on
	 * Exchange offers no event for that, so this runs whenever the organizer comes back to the pane.
	 */
	const refreshParticipants = async () => {
		const organizer = addIn.getOrganizerEmail();
		const attendees = await getAttendees(organizer);
		const key = attendees.map((email) => email.toLowerCase()).join('\n');

		if (key === listedAttendees) {
			return;
		}

		const refresh = ++lastRefresh;
		const participants = attendees.length ? await addIn.getSchedulingParticipants(organizer, attendees) : [];

		// An older answer arriving after a newer one would list attendees who are gone.
		if (refresh !== lastRefresh) {
			return;
		}

		listedAttendees = key;
		renderParticipants(participants);
	};

	const schedule = async (event) => {
		event.preventDefault();

		const confirm = elements.confirm();
		confirm.disabled = true;
		setStatus(strings.adding);

		try {
			const email = addIn.getOrganizerEmail();
			const [invitees, title] = await Promise.all([getAttendees(email), addIn.getSubject()]);

			const { url, text } = await addIn.schedule({
				email,
				invitees,
				hosts: invitees.filter((invitee) => hostChoices.get(invitee.toLowerCase())),
				profile: elements.profile().value,
				title,
			});

			await addIn.appendToBody(text, url);

			elements.form().hidden = true;
			setStatus(strings.added, 'success');
		} catch (error) {
			console.error(error);
			setStatus(error.status === 403 ? strings.notAvailable : strings.error, 'error');
			confirm.disabled = false;
		}
	};

	const start = async () => {
		applyStrings();
		setStatus(strings.loading);

		try {
			const options = await addIn.getSchedulingOptions(addIn.getOrganizerEmail());

			if (!options.canSchedule || !options.profiles.length) {
				setStatus(strings.notAvailable, 'error');
				return;
			}

			renderProfiles(options.profiles);
			await refreshParticipants();

			elements.form().addEventListener('submit', schedule);
			window.addEventListener('focus', () => refreshParticipants().catch((error) => console.error(error)));
			elements.form().hidden = false;
			setStatus('');
		} catch (error) {
			console.error(error);
			setStatus(strings.unreachable, 'error');
		}
	};

	void addIn.ready().then(start);
})();

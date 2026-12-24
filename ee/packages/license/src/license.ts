import crypto from 'node:crypto';

import type {
	ILicenseTag,
	LicenseEvents,
	ILicenseV2,
	ILicenseV3,
	LicenseLimitKind,
	BehaviorWithContext,
	LicenseBehavior,
	LicenseCandidateSource,
	LicenseDiagnostics,
	LicenseDiagnosticsCandidate,
	LicenseInfo,
	LicenseValidationOptions,
	LimitContext,
	LicenseModule,
} from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import { getLicenseLimit } from './deprecated';
import type { getAppsConfig, getMaxActiveUsers, getUnmodifiedLicenseAndModules } from './deprecated';
import { DuplicatedLicenseError } from './errors/DuplicatedLicenseError';
import { InvalidLicenseError } from './errors/InvalidLicenseError';
import { NotReadyForValidation } from './errors/NotReadyForValidation';
import type { onLicense } from './events/deprecated';
import { behaviorTriggered, behaviorTriggeredToggled, licenseInvalidated, licenseValidated } from './events/emitter';
import type {
	onBehaviorTriggered,
	onInvalidFeature,
	onInvalidateLicense,
	onLimitReached,
	onModule,
	onToggledFeature,
	onValidFeature,
	onValidateLicense,
} from './events/listeners';
import type { overwriteClassOnLicense } from './events/overwriteClassOnLicense';
import { logger } from './logger';
import type { getModuleDefinition, hasModule } from './modules';
import { getExternalModules, getModules, invalidateAll, replaceModules } from './modules';
import { applyPendingLicense, clearPendingLicense, hasPendingLicense, isPendingLicense, setPendingLicense } from './pendingLicense';
import type { getTags } from './tags';
import { replaceTags } from './tags';
import { decrypt } from './token';
import { convertToV3 } from './v2/convertToV3';
import { filterBehaviorsResult } from './validation/filterBehaviorsResult';
import type { setLicenseLimitCounter } from './validation/getCurrentValueForLicenseLimit';
import { getCurrentValueForLicenseLimit } from './validation/getCurrentValueForLicenseLimit';
import { getModulesToDisable } from './validation/getModulesToDisable';
import { isBehaviorsInResult } from './validation/isBehaviorsInResult';
import { isReadyForValidation } from './validation/isReadyForValidation';
import { runValidation } from './validation/runValidation';
import { validateDefaultLimits } from './validation/validateDefaultLimits';
import { validateFormat } from './validation/validateFormat';
import { validateLicenseLimits } from './validation/validateLicenseLimits';
import { isPeriodInvalid } from './validation/validateLicensePeriods';
import { matchesServerUrl } from './validation/validateLicenseUrl';

const globalLimitKinds: LicenseLimitKind[] = ['activeUsers', 'guestUsers', 'privateApps', 'marketplaceApps', 'monthlyActiveContacts'];

// The behaviors that decide whether (and how) a license is installed. Shared between the actual
// validation performed on apply and the dry-run preview so both stay in sync if a behavior is added.
const licenseValidationBehaviors: LicenseBehavior[] = [
	'invalidate_license',
	'start_fair_policy',
	'prevent_installation',
	'disable_modules',
];

export abstract class LicenseManager extends Emitter<LicenseEvents> {
	abstract validateFormat: typeof validateFormat;

	abstract hasModule: typeof hasModule;

	abstract getModules: typeof getModules;

	abstract getModuleDefinition: typeof getModuleDefinition;

	abstract getExternalModules: typeof getExternalModules;

	abstract getTags: typeof getTags;

	abstract overwriteClassOnLicense: typeof overwriteClassOnLicense;

	abstract setLicenseLimitCounter: typeof setLicenseLimitCounter;

	abstract getCurrentValueForLicenseLimit: typeof getCurrentValueForLicenseLimit;

	abstract isLimitReached<T extends LicenseLimitKind>(action: T, context?: Partial<LimitContext<T>>): Promise<boolean>;

	abstract onValidFeature: typeof onValidFeature;

	abstract onInvalidFeature: typeof onInvalidFeature;

	abstract onToggledFeature: typeof onToggledFeature;

	abstract onModule: typeof onModule;

	abstract onValidateLicense: typeof onValidateLicense;

	abstract onInvalidateLicense: typeof onInvalidateLicense;

	abstract onLimitReached: typeof onLimitReached;

	abstract onBehaviorTriggered: typeof onBehaviorTriggered;

	// Deprecated:
	abstract onLicense: typeof onLicense;

	// Deprecated:
	abstract getMaxActiveUsers: typeof getMaxActiveUsers;

	// Deprecated:
	abstract getAppsConfig: typeof getAppsConfig;

	// Deprecated:
	abstract getUnmodifiedLicenseAndModules: typeof getUnmodifiedLicenseAndModules;

	dataCounters = new Map<LicenseLimitKind, (context?: LimitContext<LicenseLimitKind>) => Promise<number>>();

	pendingLicense = '';

	tags = new Set<ILicenseTag>();

	modules = new Set<LicenseModule>();

	private workspaceUrl: string | undefined;

	protected _license: ILicenseV3 | undefined;

	private _unmodifiedLicense: ILicenseV2 | ILicenseV3 | undefined;

	private _valid: boolean | undefined;

	protected _lockedLicense: string | undefined;

	private states = new Map<LicenseBehavior, Map<LicenseLimitKind, boolean>>();

	public get shouldPreventActionResults() {
		const state = this.states.get('prevent_action') ?? new Map<LicenseLimitKind, boolean>();

		this.states.set('prevent_action', state);

		return state;
	}

	public get license(): ILicenseV3 | undefined {
		return this._license;
	}

	public get unmodifiedLicense(): ILicenseV2 | ILicenseV3 | undefined {
		return this._unmodifiedLicense;
	}

	public get valid(): boolean | undefined {
		return this._valid;
	}

	public get encryptedLicense(): string | undefined {
		if (!this.hasValidLicense()) {
			return undefined;
		}

		return this._lockedLicense;
	}

	public async setWorkspaceUrl(url: string) {
		this.workspaceUrl = url.replace(/\/$/, '').replace(/^https?:\/\/(.*)$/, '$1');

		if (hasPendingLicense.call(this)) {
			await applyPendingLicense.call(this);
		}
	}

	public getWorkspaceUrl() {
		return this.workspaceUrl;
	}

	public hashWorkspaceUrl(url: string) {
		return crypto.createHash('sha256').update(url).digest('hex');
	}

	public getHashedWorkspaceUrl() {
		const workspaceUrl = this.getWorkspaceUrl();

		if (!workspaceUrl) {
			return undefined;
		}

		return this.hashWorkspaceUrl(workspaceUrl);
	}

	public async revalidateLicense(options: Omit<LicenseValidationOptions, 'isNewLicense'> = {}): Promise<void> {
		if (!this.hasValidLicense()) {
			return;
		}

		try {
			await this.validateLicense({ ...options, isNewLicense: false, triggerSync: true });
		} catch (e) {
			if (e instanceof InvalidLicenseError) {
				this.invalidateLicense();
				this.emit('sync');
			}
		}
	}

	/**
	 * The sync method should be called when a license from a different instance is has changed, so the local instance
	 * needs to be updated. This method will validate the license and update the local instance if the license is valid, but will not trigger the onSync event.
	 */

	public async sync(options: Omit<LicenseValidationOptions, 'isNewLicense'> = {}): Promise<void> {
		if (!this.hasValidLicense()) {
			return;
		}

		try {
			await this.validateLicense({ ...options, isNewLicense: false, triggerSync: false });
		} catch (e) {
			if (e instanceof InvalidLicenseError) {
				this.invalidateLicense();
			}
		}
	}

	private clearLicenseData(): void {
		this._license = undefined;
		this._unmodifiedLicense = undefined;
		this._valid = false;
		this._lockedLicense = undefined;

		this.states.clear();
		clearPendingLicense.call(this);
	}

	private invalidateLicense(): void {
		this._valid = false;
		this.states.clear();
		invalidateAll.call(this);
		licenseInvalidated.call(this);
	}

	public remove(): void {
		if (!this._license) {
			return;
		}
		this.clearLicenseData();
		invalidateAll.call(this);
		this.emit('removed');
	}

	private async setLicenseV3(
		newLicense: ILicenseV3,
		encryptedLicense: string,
		originalLicense?: ILicenseV2 | ILicenseV3,
		isNewLicense?: boolean,
	): Promise<void> {
		const hadValidLicense = this.hasValidLicense();
		this.clearLicenseData();

		try {
			this._unmodifiedLicense = originalLicense || newLicense;
			this._license = newLicense;

			this._lockedLicense = encryptedLicense;
			this._valid = hadValidLicense;
			await this.validateLicense({ isNewLicense });
		} catch (e) {
			if (e instanceof InvalidLicenseError) {
				if (hadValidLicense) {
					this.invalidateLicense();
				}
			}
		}
	}

	private async setLicenseV2(newLicense: ILicenseV2, encryptedLicense: string, isNewLicense?: boolean): Promise<void> {
		return this.setLicenseV3(convertToV3(newLicense), encryptedLicense, newLicense, isNewLicense);
	}

	private async decodeLicense(encryptedLicense: string): Promise<ILicenseV3> {
		await validateFormat(encryptedLicense);

		const decrypted = JSON.parse(await decrypt(encryptedLicense));
		const license: ILicenseV3 = encryptedLicense.startsWith('RCV3_') ? decrypted : convertToV3(decrypted);
		return license;
	}

	private isLicenseDuplicated(encryptedLicense: string): boolean {
		return Boolean(this._lockedLicense && this._lockedLicense === encryptedLicense);
	}

	private async validateLicense(
		options: LicenseValidationOptions = {
			triggerSync: true,
		},
	): Promise<void> {
		if (!this._license) {
			throw new InvalidLicenseError();
		}

		if (!isReadyForValidation.call(this)) {
			throw new NotReadyForValidation();
		}

		const validationResult = await runValidation.call(this, this._license, {
			behaviors: licenseValidationBehaviors,
			...options,
		});

		if (isBehaviorsInResult(validationResult, ['invalidate_license', 'prevent_installation'])) {
			throw new InvalidLicenseError();
		}

		const shouldLogModules = !this._valid || options.isNewLicense;

		this._valid = true;

		if (this._license.information.tags) {
			replaceTags.call(this, this._license.information.tags);
		}

		const disabledModules = getModulesToDisable(validationResult);
		const modulesToEnable = this._license.grantedModules.filter(({ module }) => !disabledModules.includes(module));

		const modulesChanged = replaceModules.call(
			this,
			modulesToEnable.map(({ module }) => module),
		);

		if (shouldLogModules || modulesChanged) {
			logger.log({ msg: 'License validated', modules: modulesToEnable });
		}

		if (!options.isNewLicense) {
			this.triggerBehaviorEvents(validationResult);
		}

		licenseValidated.call(this);

		// If something changed in the license and the sync option is enabled, trigger a sync
		if (
			((!options.isNewLicense &&
				filterBehaviorsResult(validationResult, ['invalidate_license', 'start_fair_policy', 'prevent_installation'])) ||
				modulesChanged) &&
			options.triggerSync
		) {
			this.emit('sync');
		}
	}

	/**
	 * Validates a license against the current workspace state without applying it.
	 *
	 * Runs the same validation pipeline used when a license is set (URL, periods and limits),
	 * but does not store the license, change validity, replace modules/tags nor emit events.
	 * It is meant to power a preview of whether a license would be accepted before committing
	 * to it from the admin UI.
	 *
	 * Returns whether the license would be accepted and, when not, the behaviors that reject it.
	 * A malformed string is reported as invalid with no reasons rather than thrown, so callers can
	 * treat every rejected license uniformly. Mirrors the apply path in throwing
	 * `NotReadyForValidation` while the workspace can't validate yet.
	 */
	public async validateLicenseForPreview(
		encryptedLicense: string,
	): Promise<{ valid: true } | { valid: false; reasons: BehaviorWithContext[] }> {
		if (!isReadyForValidation.call(this)) {
			throw new NotReadyForValidation();
		}

		let license: ILicenseV3;
		try {
			license = await this.decodeLicense(encryptedLicense);
		} catch (err) {
			logger.error({ msg: 'Invalid raw license provided for validation preview', err });
			return { valid: false, reasons: [] };
		}

		const validationResult = await runValidation.call(this, license, {
			behaviors: licenseValidationBehaviors,
			isNewLicense: true,
			suppressLog: true,
		});

		const reasons = filterBehaviorsResult(validationResult, ['invalidate_license', 'prevent_installation']);

		return reasons.length ? { valid: false, reasons } : { valid: true };
	}

	public async getDiagnostics({
		candidates,
	}: {
		candidates: { source: LicenseCandidateSource; token: string }[];
	}): Promise<LicenseDiagnostics> {
		const tokens = new Map<string, LicenseCandidateSource[]>();
		for (const { source, token } of candidates) {
			const trimmed = (token ?? '').trim();
			if (trimmed) {
				tokens.set(trimmed, [...(tokens.get(trimmed) ?? []), source]);
			}
		}

		const hasValidLicense = this.hasValidLicense();
		let status: LicenseDiagnostics['status'] = tokens.size > 0 || this._license ? 'invalid' : 'none';
		if (hasValidLicense) {
			status = 'valid';
		}
		const pending = hasPendingLicense.call(this);
		const workspaceUrl = this.getWorkspaceUrl();

		if (!workspaceUrl || !isReadyForValidation.call(this)) {
			return { status, ready: false, workspace: { normalizedUrl: workspaceUrl }, candidates: [], pending, needsReapply: false };
		}

		const urlHash = this.hashWorkspaceUrl(workspaceUrl);

		const results = await Promise.all([...tokens].map(([token, sources]) => this.diagnoseCandidate(token, sources, workspaceUrl, urlHash)));

		const loadedValid = results.find((candidate) => candidate.loaded && candidate.decoded && candidate.valid);
		const lead = loadedValid ?? results.find((candidate) => candidate.sources.includes('setting')) ?? results[0];

		return {
			status,
			ready: true,
			workspace: { normalizedUrl: workspaceUrl, urlHash },
			diagnosed: lead?.sources[0],
			candidates: results,
			pending,
			needsReapply: !hasValidLicense && results.some((candidate) => candidate.decoded && candidate.valid),
		};
	}

	private async diagnoseCandidate(
		token: string,
		sources: LicenseCandidateSource[],
		workspaceUrl: string,
		urlHash: string,
	): Promise<LicenseDiagnosticsCandidate> {
		const candidate = { sources, tokenTail: token.length > 8 ? token.slice(-8) : '', loaded: token === this._lockedLicense };

		let license: ILicenseV3;
		try {
			license = await this.decodeLicense(token);
		} catch {
			return { ...candidate, decoded: false };
		}

		const behaviors = await runValidation.call(this, license, {
			behaviors: licenseValidationBehaviors,
			isNewLicense: !sources.includes('setting'),
			suppressLog: true,
		});

		return {
			...candidate,
			decoded: true,
			valid: !filterBehaviorsResult(behaviors, ['invalidate_license', 'prevent_installation']).length,
			trial: license.information.trial,
			offline: license.information.offline,
			createdAt: license.information.createdAt,
			tags: license.information.tags ?? [],
			validPeriods: license.validation.validPeriods.map(({ validFrom, validUntil, invalidBehavior }) => ({
				validFrom,
				validUntil,
				invalidBehavior,
				inRange: !isPeriodInvalid(validFrom, validUntil),
			})),
			serverUrls: license.validation.serverUrls.map((url) => ({ ...url, matches: matchesServerUrl(url, workspaceUrl, urlHash) })),
			behaviors,
		};
	}

	public async setLicense(encryptedLicense: string, isNewLicense = true): Promise<boolean> {
		if (!(await validateFormat(encryptedLicense))) {
			throw new InvalidLicenseError();
		}

		if (this.isLicenseDuplicated(encryptedLicense)) {
			// If there is a pending license but the user is trying to revert to the license that is currently active
			if (hasPendingLicense.call(this) && !isPendingLicense.call(this, encryptedLicense)) {
				// simply remove the pending license
				clearPendingLicense.call(this);
				throw new Error('Invalid license');
			}

			/**
			 * The license can be set with future minimum date, failing during the first set,
			 * but if the user tries to set the same license again later it can be valid or not, so we need to check it again
			 */
			if (this.hasValidLicense()) {
				throw new DuplicatedLicenseError();
			}
		}

		if (!isReadyForValidation.call(this)) {
			// If we can't validate the license data yet, but is a valid license string, store it to validate when we can
			setPendingLicense.call(this, encryptedLicense);
			throw new NotReadyForValidation();
		}

		logger.info('New Enterprise License');
		try {
			const decrypted = JSON.parse(await decrypt(encryptedLicense));

			logger.debug({ msg: 'license', decrypted });

			if (!encryptedLicense.startsWith('RCV3_')) {
				await this.setLicenseV2(decrypted, encryptedLicense, isNewLicense);
				return true;
			}
			await this.setLicenseV3(decrypted, encryptedLicense, decrypted, isNewLicense);

			this.emit('installed');

			return true;
		} catch (err) {
			logger.error({ msg: 'Invalid raw license', encryptedLicense, err });

			throw new InvalidLicenseError();
		}
	}

	private triggerBehaviorEvents(validationResult: BehaviorWithContext[]): void {
		for (const { ...options } of validationResult) {
			behaviorTriggered.call(this, { ...options });
		}
	}

	private triggerBehaviorEventsToggled(validationResult: BehaviorWithContext[]): void {
		for (const { ...options } of validationResult) {
			behaviorTriggeredToggled.call(this, { ...options });
		}
	}

	public hasValidLicense(): boolean {
		return Boolean(this.getLicense());
	}

	public getLicense(): ILicenseV3 | undefined {
		if (this._valid && this._license) {
			return this._license;
		}

		return undefined;
	}

	public hasOfflineLicense(): boolean {
		return this.getLicense()?.information.offline ?? false;
	}

	public syncShouldPreventActionResults(actions: Record<LicenseLimitKind, boolean>): void {
		for (const [action, shouldPreventAction] of Object.entries(actions)) {
			this.shouldPreventActionResults.set(action as LicenseLimitKind, shouldPreventAction);
		}
	}

	public async shouldPreventActionResultsMap(): Promise<{
		[key in LicenseLimitKind]: boolean;
	}> {
		const keys: LicenseLimitKind[] = [
			'activeUsers',
			'guestUsers',
			'roomsPerGuest',
			'privateApps',
			'marketplaceApps',
			'monthlyActiveContacts',
		];

		const license = this.getLicense();

		const items = await Promise.all(
			keys.map(async (limit): Promise<[LicenseLimitKind, boolean]> => {
				const cached = this.shouldPreventActionResults.get(limit);

				if (cached !== undefined) {
					return [limit, cached];
				}

				const fresh = license
					? isBehaviorsInResult(
							await validateLicenseLimits.call(this, license, {
								behaviors: ['prevent_action'],
								limits: [limit],
							}),
							['prevent_action'],
						)
					: isBehaviorsInResult(await validateDefaultLimits.call(this, { behaviors: ['prevent_action'], limits: [limit] }), [
							'prevent_action',
						]);

				this.shouldPreventActionResults.set(limit, fresh);

				return [limit, fresh];
			}),
		);

		return Object.fromEntries(items) as Record<LicenseLimitKind, boolean>;
	}

	public async shouldPreventAction<T extends LicenseLimitKind>(
		action: T,
		extraCount = 0,
		context: Partial<LimitContext<T>> = {},
		{ suppressLog }: Pick<LicenseValidationOptions, 'suppressLog'> = {
			suppressLog: process.env.LICENSE_VALIDATION_SUPPRESS_LOG !== 'false',
		},
	): Promise<boolean> {
		const options: LicenseValidationOptions = {
			...(extraCount && { behaviors: ['prevent_action'] }),
			isNewLicense: false,
			suppressLog: !!suppressLog,
			limits: [action],
			context: {
				[action]: {
					extraCount,
					...context,
				},
			},
		};

		const license = this.getLicense();
		if (!license) {
			return isBehaviorsInResult(await validateDefaultLimits.call(this, options), ['prevent_action']);
		}

		const validationResult = await runValidation.call(this, license, options);

		const shouldPreventAction = isBehaviorsInResult(validationResult, ['prevent_action']);

		// extra values should not call events since they are not actually reaching the limit just checking if they would
		if (extraCount) {
			return shouldPreventAction;
		}

		// check if any of the behaviors that should trigger a sync changed
		if (
			(['invalidate_license', 'disable_modules', 'start_fair_policy'] as const).some((behavior) => {
				const hasChanged = this.consolidateBehaviorState(action, behavior, isBehaviorsInResult(validationResult, [behavior]));
				if (hasChanged && behavior === 'start_fair_policy') {
					this.triggerBehaviorEventsToggled([
						{
							behavior: 'start_fair_policy',
							reason: 'limit',
							limit: action,
						},
					]);
				}
				return hasChanged;
			})
		) {
			await this.revalidateLicense();
		}

		const eventsToEmit = shouldPreventAction
			? filterBehaviorsResult(validationResult, ['prevent_action'])
			: [
					{
						behavior: 'allow_action',
						modules: [],
						reason: 'limit',
						limit: action,
					} as BehaviorWithContext,
				];

		if (this.consolidateBehaviorState(action, 'prevent_action', shouldPreventAction)) {
			this.triggerBehaviorEventsToggled(eventsToEmit);
		}

		this.triggerBehaviorEvents(eventsToEmit);

		return shouldPreventAction;
	}

	private consolidateBehaviorState<T extends LicenseLimitKind>(action: T, behavior: LicenseBehavior, triggered: boolean): boolean {
		// check if the behavior changed
		const state = this.states.get(behavior) ?? new Map<LicenseLimitKind, boolean>();

		const currentState = state.get(action) ?? false;

		if (currentState === triggered) {
			return false;
		}

		// if it changed, update the state
		state.set(action, triggered);

		this.states.set(behavior, state);
		return true;
	}

	public async getInfo({
		limits: includeLimits,
		currentValues: loadCurrentValues,
		license: includeLicense,
	}: {
		limits: boolean;
		currentValues: boolean;
		license: boolean;
	}): Promise<LicenseInfo> {
		const activeModules = getModules.call(this);
		const externalModules = getExternalModules.call(this);
		const license = this.getLicense();

		// Get all limits present in the license and their current value
		const limits = Object.fromEntries(
			(includeLimits &&
				(await Promise.all(
					globalLimitKinds
						.map((limitKey) => [limitKey, getLicenseLimit(license, limitKey)] as const)
						.map(async ([limitKey, max]) => {
							return [
								limitKey,
								{
									...(loadCurrentValues && { value: await getCurrentValueForLicenseLimit.call(this, limitKey) }),
									max,
								},
							];
						}),
				))) ||
				[],
		);

		return {
			license: (includeLicense && license) || undefined,
			activeModules,
			externalModules,
			preventedActions: await this.shouldPreventActionResultsMap(),
			limits: limits as Record<LicenseLimitKind, { max: number; value: number }>,
			tags: license?.information.tags || [],
			trial: Boolean(license?.information.trial),
			hasValidLicense: this.hasValidLicense(),
		};
	}
}

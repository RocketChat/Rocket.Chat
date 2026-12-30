type FieldMatcher<TValue> = TValue | ((value: TValue) => boolean);

/** Each field must equal the value given, or satisfy the predicate given. A rule counts calls per distinct value of these fields. */
export type RateLimitMatch<TInput> = { [K in keyof TInput]?: FieldMatcher<TInput[K]> };

export type ExceededReply = {
	allowed: false;
	timeToReset: number;
	numInvocationsLeft: 0;
	numInvocationsExceeded: number;
};

type RateLimitRule<TInput> = {
	match: RateLimitMatch<TInput>;
	numRequestsAllowed: number;
	/** In milliseconds. One window serves every counter of the rule; the first starts when the rule is added. */
	intervalTime: number;
	onExceeded?: (reply: ExceededReply, input: TInput) => void;
};

type RateLimitResult = {
	allowed: boolean;
	timeToReset: number;
	numInvocationsLeft: number;
};

class Rule<TInput extends object> {
	private readonly fields: (keyof TInput)[];

	private counters = new Map<string, number>();

	private windowStart = Date.now();

	constructor(readonly definition: RateLimitRule<TInput>) {
		this.fields = Object.keys(definition.match) as (keyof TInput)[];
	}

	matches(input: TInput): boolean {
		return this.fields.every((field) => {
			const matcher = this.definition.match[field];
			return typeof matcher === 'function' ? Boolean((matcher as (value: unknown) => boolean)(input[field])) : matcher === input[field];
		});
	}

	count(input: TInput, now: number): { invocations: number; timeToReset: number } {
		if (now - this.windowStart > this.definition.intervalTime) {
			this.counters.clear();
			this.windowStart = now;
		}

		const key = this.fields.map((field) => `${String(field)}${String(input[field])}`).join('');
		const invocations = (this.counters.get(key) ?? 0) + 1;
		this.counters.set(key, invocations);

		return { invocations, timeToReset: this.definition.intervalTime - (now - this.windowStart) };
	}
}

/** A set of rules, each limiting the calls it matches to a number per fixed window. Counters live in this process only. */
export class RateLimiter<TInput extends object> {
	private readonly rules = new Map<number, Rule<TInput>>();

	private lastRuleId = 0;

	addRule(rule: RateLimitRule<TInput>): number {
		this.lastRuleId += 1;
		this.rules.set(this.lastRuleId, new Rule(rule));
		return this.lastRuleId;
	}

	removeRule(ruleId: number): void {
		this.rules.delete(ruleId);
	}

	/**
	 * Counts the call against every rule it matches, in the order the rules were added. The call is refused when any
	 * rule is over its limit, and then `timeToReset` is the longest wait any of them, or an allowed rule seen before
	 * them, reports. Otherwise `numInvocationsLeft` and `timeToReset` come from the rule with the fewest calls left.
	 */
	consume(input: TInput): RateLimitResult {
		const now = Date.now();
		const result: RateLimitResult = { allowed: true, timeToReset: 0, numInvocationsLeft: Infinity };

		// a matcher that throws must leave every counter as it was
		const matchedRules = this.rules
			.values()
			.filter((rule) => rule.matches(input))
			.toArray();

		for (const rule of matchedRules) {
			const { invocations, timeToReset } = rule.count(input, now);
			const { numRequestsAllowed, onExceeded } = rule.definition;

			if (invocations > numRequestsAllowed) {
				result.allowed = false;
				result.numInvocationsLeft = 0;
				result.timeToReset = Math.max(result.timeToReset, timeToReset);
				try {
					onExceeded?.(
						{ allowed: false, timeToReset, numInvocationsLeft: 0, numInvocationsExceeded: invocations - numRequestsAllowed },
						input,
					);
				} catch (err) {
					console.error(err);
				}
			} else if (result.allowed && numRequestsAllowed - invocations < result.numInvocationsLeft) {
				result.timeToReset = timeToReset;
				result.numInvocationsLeft = numRequestsAllowed - invocations;
			}
		}

		return result;
	}
}

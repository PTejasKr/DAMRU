/**
 * Damru — Flagsmith Experimentation & Verification Plugin
 *
 * Reusable A/B experimentation client with:
 * - Flagsmith Environment API integration (Cloud or Self-Hosted)
 * - Deterministic local multivariate bucketing fallback when offline
 * - Conversion event tracking & bounded memory store
 * - Bayesian Beta-Binomial win-probability engine
 */

const crypto = require('node:crypto');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_.-]{1,128}$/;
const MAX_ASSIGNMENTS = 50000;

class FlagsmithExperimentClient {
  /**
   * @param {object} options
   * @param {string} [options.environmentKey] Flagsmith Environment API key
   * @param {string} [options.apiUrl] Flagsmith API base URL
   * @param {string} [options.flagName] Multivariate flag name
   * @param {string[]} [options.variants] Variant names
   */
  constructor(options = {}) {
    this.environmentKey = options.environmentKey !== undefined
      ? options.environmentKey
      : (process.env.FLAGSMITH_ENV_KEY || '');
    const rawUrl = (options.apiUrl || process.env.FLAGSMITH_API_URL || 'https://edge.api.flagsmith.com/api/v1').replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(rawUrl)) {
      throw new Error('apiUrl must use http:// or https://');
    }
    this.apiUrl = rawUrl;
    this.flagName = options.flagName || 'signup_form_variant';
    this.variants = options.variants || ['control_6_field', 'variant_3_field'];
    this.mode = this.environmentKey ? 'flagsmith-api' : 'local-experiment-engine';

    this.reset();
  }

  reset() {
    this.stats = Object.create(null);
    for (const v of this.variants) {
      this.stats[v] = { impressions: 0, conversions: 0 };
    }
    this.assignments = new Map();
  }

  static validateIdentifier(value, label = 'userId') {
    if (typeof value !== 'string' || !SAFE_ID_REGEX.test(value)) {
      throw new Error(`${label} must be 1-128 characters of [a-zA-Z0-9_.-]`);
    }
  }

  bucketLocally(userId) {
    const hash = crypto.createHash('sha256').update(`${this.flagName}:${userId}`).digest();
    const bucket = hash.readUInt32BE(0) % this.variants.length;
    return this.variants[bucket];
  }

  _recordAssignment(userId, variant) {
    if (this.assignments.has(userId)) return;
    if (this.assignments.size >= MAX_ASSIGNMENTS) {
      const oldestKey = this.assignments.keys().next().value;
      this.assignments.delete(oldestKey);
    }
    this.assignments.set(userId, variant);
    this.stats[variant].impressions += 1;
  }

  async evaluate(userId) {
    FlagsmithExperimentClient.validateIdentifier(userId, 'userId');

    let variant = null;
    let source = 'local-bucketing';

    if (this.environmentKey) {
      try {
        const res = await fetch(`${this.apiUrl}/identities/?identifier=${encodeURIComponent(userId)}`, {
          headers: { 'X-Environment-Key': this.environmentKey },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const data = await res.json();
          const flag = (data.flags || []).find((f) => f.feature?.name === this.flagName);
          if (flag && flag.enabled && flag.feature_state_value) {
            const candidate = String(flag.feature_state_value);
            if (Object.hasOwn(this.stats, candidate)) {
              variant = candidate;
              source = 'flagsmith-api';
            }
          }
        }
      } catch {
        // Graceful fallback to local deterministic bucketing
      }
    }

    if (!variant || !Object.hasOwn(this.stats, variant)) {
      variant = this.bucketLocally(userId);
    }

    this._recordAssignment(userId, variant);

    return {
      userId,
      flagName: this.flagName,
      variant: this.assignments.get(userId),
      source,
    };
  }

  trackConversion(userId, eventName = 'signup_completed') {
    FlagsmithExperimentClient.validateIdentifier(userId, 'userId');
    FlagsmithExperimentClient.validateIdentifier(eventName, 'eventName');

    const variant = this.assignments.get(userId) || this.bucketLocally(userId);
    this._recordAssignment(userId, variant);
    this.stats[variant].conversions += 1;

    return {
      tracked: true,
      userId,
      eventName,
      variant,
    };
  }

  static sampleGamma(shape) {
    if (shape < 1) {
      return FlagsmithExperimentClient.sampleGamma(shape + 1) * Math.pow(Math.random(), 1 / shape);
    }
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    while (true) {
      let x, v;
      do {
        const u1 = Math.random();
        const u2 = Math.random();
        x = Math.sqrt(-2 * Math.log(u1 || 1e-12)) * Math.cos(2 * Math.PI * u2);
        v = 1 + c * x;
      } while (v <= 0);
      v = v * v * v;
      const u = Math.random();
      if (u < 1 - 0.0331 * (x * x) * (x * x)) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }

  static sampleBeta(alpha, beta) {
    const x = FlagsmithExperimentClient.sampleGamma(alpha);
    const y = FlagsmithExperimentClient.sampleGamma(beta);
    return x / (x + y);
  }

  getResults(simulations = 4000) {
    const [controlKey, variantKey] = this.variants;
    const c = this.stats[controlKey];
    const v = this.stats[variantKey];

    const cRate = c.impressions > 0 ? c.conversions / c.impressions : 0;
    const vRate = v.impressions > 0 ? v.conversions / v.impressions : 0;

    let variantWins = 0;
    const cAlpha = 1 + c.conversions;
    const cBeta = 1 + Math.max(0, c.impressions - c.conversions);
    const vAlpha = 1 + v.conversions;
    const vBeta = 1 + Math.max(0, v.impressions - v.conversions);

    for (let i = 0; i < simulations; i++) {
      const cSample = FlagsmithExperimentClient.sampleBeta(cAlpha, cBeta);
      const vSample = FlagsmithExperimentClient.sampleBeta(vAlpha, vBeta);
      if (vSample > cSample) variantWins++;
    }

    const variantWinProb = variantWins / simulations;
    const controlWinProb = 1 - variantWinProb;
    const relativeLift = cRate > 0 ? ((vRate - cRate) / cRate) * 100 : 0;

    return {
      flagName: this.flagName,
      mode: this.mode,
      hypothesis: 'A streamlined 3-field signup form converts higher than a 6-field signup form.',
      variants: {
        [controlKey]: {
          ...c,
          conversionRate: Number((cRate * 100).toFixed(2)),
          winProbability: Number((controlWinProb * 100).toFixed(2)),
        },
        [variantKey]: {
          ...v,
          conversionRate: Number((vRate * 100).toFixed(2)),
          winProbability: Number((variantWinProb * 100).toFixed(2)),
        },
      },
      relativeLiftPercent: Number(relativeLift.toFixed(2)),
      recommendedWinner: variantWinProb >= 0.9 ? variantKey : controlWinProb >= 0.9 ? controlKey : 'inconclusive_need_more_traffic',
    };
  }
}

module.exports = { FlagsmithExperimentClient };

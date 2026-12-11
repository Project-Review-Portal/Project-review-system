const Config = require('../models/Config');

/**
 * Returns the list of valid slotTypes based on the Config for a given programme.
 * e.g. if numReviews=3 and vivaRequired=true => ['review1','review2','review3','viva']
 *      if numReviews=2 and vivaRequired=false => ['review1','review2']
 * @param {string|null} programme - The programme name to scope the config lookup.
 */
const getReviewSettings = async (programme = null, sessionId = null) => {
    const filter = programme ? { programme } : {};
    let config = null;

    if (sessionId) {
        config = await Config.findOne({ ...filter, session: sessionId });
    }
    if (!config) {
        config = await Config.findOne(filter);
    }

    const numReviews = (config && config.numReviews) ? config.numReviews : 3;
    const vivaRequired = config ? config.vivaRequired : true;
    const review0Required = config ? (config.review0Required ?? true) : true;

    const validSlotTypes = [];
    if (review0Required) {
        validSlotTypes.push('review0');
    }
    for (let i = 1; i <= numReviews; i++) {
        validSlotTypes.push(`review${i}`);
    }
    if (vivaRequired) {
        validSlotTypes.push('viva');
    }

    return { numReviews, vivaRequired, review0Required, validSlotTypes };
};

/**
 * Converts a Mongoose Map or plain object of stage hours into a plain numeric object.
 */
const toPlainHoursMap = (raw) => {
    if (!raw) return {};
    const source = raw instanceof Map
        ? Object.fromEntries(raw.entries())
        : (typeof raw.toObject === 'function' ? raw.toObject() : raw);
    const result = {};
    Object.entries(source || {}).forEach(([k, v]) => {
        const num = Number(v);
        result[k] = Number.isFinite(num) && num >= 0 ? num : 0;
    });
    return result;
};

/**
 * Builds an ordered map of hours for active validSlotTypes and returns the active sum.
 */
const resolveStageHours = (rawMap, validSlotTypes, legacyTotal = 0) => {
    const plain = toPlainHoursMap(rawMap);
    const stageHours = {};
    let hasConfiguredStage = false;
    let total = 0;

    validSlotTypes.forEach((slot) => {
        if (Object.prototype.hasOwnProperty.call(plain, slot)) {
            hasConfiguredStage = true;
        }
        const val = plain[slot] ?? 0;
        stageHours[slot] = val;
        total += val;
    });

    return {
        stageHours,
        hasConfiguredStage,
        totalHours: hasConfiguredStage ? total : (Number(legacyTotal) || 0)
    };
};

module.exports = { getReviewSettings, toPlainHoursMap, resolveStageHours };

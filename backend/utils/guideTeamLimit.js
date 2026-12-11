const Team = require('../models/Team');
const DesignationTeamLimit = require('../models/DesignationTeamLimit');
const FacultyTeamLimit = require('../models/FacultyTeamLimit');

const mongoose = require('mongoose');

async function buildDesignationLimitMap(programmeType, sessionId = null) {
    const progType = programmeType || 'B.E. CSE';
    const query = sessionId ? { session: sessionId } : {};
    const [limits, facultyLimits] = await Promise.all([
        DesignationTeamLimit.find(query),
        FacultyTeamLimit.find(query)
    ]);

    const isBE = progType === 'UG' || progType === 'B.E COMPUTER SCIENCE AND ENGINEERING' || progType === 'B.E. CSE';
    const map = new Map();
    for (const entry of limits) {
        const limitVal = isBE ? entry.ugLimit : entry.pgLimit;
        map.set(entry.designation.trim().toLowerCase(), limitVal);
    }

    const facultyMap = new Map();
    for (const entry of facultyLimits) {
        if (entry.faculty) {
            const limitVal = isBE ? entry.ugLimit : entry.pgLimit;
            facultyMap.set(entry.faculty.toString(), limitVal);
        }
    }
    map.facultyLimits = facultyMap;
    return map;
}

async function getTeamCountsByGuideIds(guideIds, programmeType, sessionId = null) {
    if (!guideIds.length) {
        return new Map();
    }

    const progType = programmeType || 'B.E. CSE';
    const isBE = progType === 'UG' || progType === 'B.E COMPUTER SCIENCE AND ENGINEERING' || progType === 'B.E. CSE';
    const programmeQuery = isBE 
        ? { programme: 'B.E. CSE' } 
        : { programme: { $ne: 'B.E. CSE' } };

    const sessionMatch = sessionId ? { session: new mongoose.Types.ObjectId(sessionId) } : {};

    const counts = await Team.aggregate([
        {
            $match: {
                guidePreference: { $in: guideIds },
                status: 'approved', // Only accepted teams count toward the limit
                ...programmeQuery,
                ...sessionMatch
            }
        },
        {
            $group: {
                _id: '$guidePreference',
                count: { $sum: 1 }
            }
        }
    ]);

    const map = new Map();
    for (const row of counts) {
        map.set(row._id.toString(), row.count);
    }
    return map;
}

function resolveGuideLimitStatus(guide, currentCount, limitMap) {
    const guideId = guide && (guide._id || guide.id) ? (guide._id || guide.id).toString() : '';

    // Priority 1: Exceptional Faculty Team Limit
    if (guideId && limitMap.facultyLimits && limitMap.facultyLimits.has(guideId)) {
        const teamLimit = limitMap.facultyLimits.get(guideId);
        return {
            canRequest: currentCount < teamLimit,
            teamLimit,
            currentTeamCount: currentCount
        };
    }

    // Priority 2: Designation Team Limit
    const designationKey = ((guide && guide.designation) || '').trim().toLowerCase();

    if (!designationKey || !limitMap.has(designationKey)) {
        return {
            canRequest: true,
            teamLimit: null,
            currentTeamCount: currentCount
        };
    }

    const teamLimit = limitMap.get(designationKey);
    const canRequest = currentCount < teamLimit;

    return {
        canRequest,
        teamLimit,
        currentTeamCount: currentCount
    };
}

module.exports = {
    buildDesignationLimitMap,
    getTeamCountsByGuideIds,
    resolveGuideLimitStatus
};

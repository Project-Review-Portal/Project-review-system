const Team = require('../models/Team');
const User = require('../models/User');
const Panel = require('../models/Panel');
const TimeTable = require('../models/TimeTable');
const Config = require('../models/Config');
const Attendance = require('../models/Attendance');
const Mark = require('../models/Mark');
const FinalReport = require('../models/FinalReport');
const SlotAssignmentQueue = require('../models/SlotAssignmentQueue');
const fs = require('fs');
const path = require('path');
const { getReviewSettings } = require('../utils/reviewSettings');

const buildTeamQuery = async (req) => {
    const userId = req.user.id;
    const role = req.headers['x-selected-role'] || req.user.role;
    const mongoose = require('mongoose');

    let query = { status: 'approved' };
    if (req.sessionId) {
        query.session = req.sessionId;
    }

    if (role === 'coordinator' || role === 'assistant coordinator') {
        const selectedPanelId = req.headers['x-selected-panel-id'];
        let panel;
        if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
            const panelQuery = {
                _id: selectedPanelId,
                panelType: 'review',
                $or: [
                    { coordinator: userId },
                    { assistantCoordinators: userId }
                ]
            };
            if (req.sessionId) panelQuery.session = req.sessionId;
            panel = await Panel.findOne(panelQuery) || await Panel.findOne({
                _id: selectedPanelId,
                panelType: 'review',
                $or: [
                    { coordinator: userId },
                    { assistantCoordinators: userId }
                ]
            });
        }
        if (!panel) {
            const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
            let cleanProg = String(selectedProgramme || 'B.E. CSE').trim();
            if (cleanProg.includes(',')) cleanProg = cleanProg.split(',')[0].trim();
            if (cleanProg.toLowerCase() === 'ug' || cleanProg === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
                cleanProg = 'B.E. CSE';
            }
            const panelQuery = {
                panelType: 'review',
                $or: [
                    { coordinator: userId },
                    { assistantCoordinators: userId }
                ],
                programme: cleanProg
            };
            if (req.sessionId) panelQuery.session = req.sessionId;
            panel = await Panel.findOne(panelQuery) || await Panel.findOne({
                panelType: 'review',
                $or: [
                    { coordinator: userId },
                    { assistantCoordinators: userId }
                ],
                programme: cleanProg
            });
        }

        if (panel) {
            query.panel = panel._id;
        } else {
            // Coordinator has no panels, return a query that matches nothing
            query._id = null;
        }
    } else if (role === 'panel') {
        const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
        let cleanProg = String(selectedProgramme || 'B.E. CSE').trim();
        if (cleanProg.includes(',')) cleanProg = cleanProg.split(',')[0].trim();
        if (cleanProg.toLowerCase() === 'ug' || cleanProg === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            cleanProg = 'B.E. CSE';
        }
        const panelQuery = { members: userId, programme: cleanProg };
        if (req.sessionId) panelQuery.session = req.sessionId;
        let panels = await Panel.find(panelQuery);
        if (panels.length === 0 && req.sessionId) {
            panels = await Panel.find({ members: userId, programme: cleanProg });
        }
        if (panels.length === 0) {
            query._id = null;
        } else {
            query.panel = { $in: panels.map(p => p._id) };
        }
    } else if (role === 'admin') {
        const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
        if (selectedProgramme) {
            let cleanProg = String(selectedProgramme).trim();
            if (cleanProg.includes(',')) cleanProg = cleanProg.split(',')[0].trim();
            if (cleanProg.toLowerCase() === 'ug' || cleanProg === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
                cleanProg = 'B.E. CSE';
            }
            query.programme = cleanProg;
        }
    } else {
        // Guide
        query.guidePreference = userId;
    }

    return query;
};

// Get all pending guide requests for the logged-in guide
exports.getGuideRequests = async (req, res) => {
    try {
        const guideId = req.user.id;
        console.log('=== Guide Request Debug ===');
        console.log('Guide ID from token:', guideId);
        console.log('User object:', req.user);

        // First, verify the guide exists
        const guide = await User.findById(guideId);
        console.log('Guide found in database:', guide ? 'Yes' : 'No');

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        // Get all teams with this guide as preference (both pending and approved)
        const requests = await Team.find({
            guidePreference: guideId,
            status: { $in: ['pending', 'approved'] },
            ...sessionFilter
        })
        .populate({
            path: 'teamLeader',
            select: 'username name',
            model: 'User'
        })
        .populate({
            path: 'members',
            select: 'username name',
            model: 'User'
        });

        console.log('Teams found:', requests.length);
        console.log('Teams data:', JSON.stringify(requests, null, 2));
        console.log('=== End Guide Request Debug ===');

        res.json(requests);
    } catch (error) {
        console.error('Error fetching guide requests:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Accept a guide request
exports.acceptRequest = async (req, res) => {
    try {
        const guideId = req.user.id;
        const { teamId } = req.body;

        const team = await Team.findOne({
            _id: teamId,
            guidePreference: guideId,
            status: 'pending'
        });

        if (!team) {
            return res.status(404).json({ message: 'Team request not found or already processed.' });
        }

        // Check if accepting this team would exceed the guide's designation team limit
        const {
            buildDesignationLimitMap,
            getTeamCountsByGuideIds,
            resolveGuideLimitStatus
        } = require('../utils/guideTeamLimit');

        const isPg = team.programme && team.programme !== 'UG' && team.programme !== 'B.E COMPUTER SCIENCE AND ENGINEERING' && team.programme !== 'B.E. CSE';
        const programmeType = isPg ? 'PG' : 'UG';

        const guide = await User.findById(guideId);
        const sessionToUse = team.session || req.sessionId || null;
        const limitMap = await buildDesignationLimitMap(programmeType, sessionToUse);
        const countMap = await getTeamCountsByGuideIds([guide._id], programmeType, sessionToUse);
        const currentApprovedCount = countMap.get(guide._id.toString()) || 0;
        const limitStatus = resolveGuideLimitStatus(guide, currentApprovedCount, limitMap);

        if (limitStatus.teamLimit !== null && currentApprovedCount >= limitStatus.teamLimit) {
            return res.status(400).json({
                message: `Cannot accept: you have already reached your ${programmeType} team limit (${currentApprovedCount}/${limitStatus.teamLimit}).`
            });
        }

        // Accept the request for this team
        team.status = 'approved';
        await team.save();

        // Auto-reject remaining pending requests only if the guide is now at full capacity
        const newApprovedCount = currentApprovedCount + 1;
        if (limitStatus.teamLimit !== null && newApprovedCount >= limitStatus.teamLimit) {
            // Find all remaining pending teams for this guide
            const remainingPending = await Team.find({
                guidePreference: guideId,
                status: 'pending',
                _id: { $ne: teamId }
            });

            // Clear guidePreference and add guide to rejectedGuides so teams can request another guide
            for (const pendingTeam of remainingPending) {
                pendingTeam.guidePreference = null;
                pendingTeam.status = 'rejected';
                if (!pendingTeam.rejectedGuides.includes(guideId)) {
                    pendingTeam.rejectedGuides.push(guideId);
                }
                await pendingTeam.save();
            }
        }

        res.json({ message: 'Guide request accepted successfully!', team });

    } catch (error) {
        console.error('Error accepting guide request:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Reject a guide request
exports.rejectRequest = async (req, res) => {
    try {
        const guideId = req.user.id;
        const { teamId } = req.body;

        const team = await Team.findOne({
            _id: teamId,
            guidePreference: guideId,
            status: 'pending'
        });

        if (!team) {
            return res.status(404).json({ message: 'Team request not found or already processed.' });
        }

        // Reject the request for this team
        team.guidePreference = null; // Clear guide preference on rejection
        team.status = 'rejected';
        // Add the rejecting guide to the rejectedGuides array
        if (!team.rejectedGuides.includes(guideId)) {
            team.rejectedGuides.push(guideId);
        }
        await team.save();

        res.json({ message: 'Guide request rejected successfully!', team });

    } catch (error) {
        console.error('Error rejecting guide request:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get all teams assigned to the logged-in guide
exports.getMyTeams = async (req, res) => {
    try {
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        console.log('=== My Teams Debug ===', 'guideId:', guideId, 'session:', req.sessionId);

        // Get all teams where this guide is the assigned guide
        let teams = await Team.find({
            guidePreference: guideId,
            status: 'approved',
            ...sessionFilter
        })
        .populate({
            path: 'teamLeader',
            select: 'username name',
            model: 'User'
        })
        .populate({
            path: 'members',
            select: 'username name',
            model: 'User'
        });

        if ((!teams || teams.length === 0) && req.sessionId) {
            teams = await Team.find({
                guidePreference: guideId,
                status: 'approved'
            })
            .populate({
                path: 'teamLeader',
                select: 'username name',
                model: 'User'
            })
            .populate({
                path: 'members',
                select: 'username name',
                model: 'User'
            });
        }

        console.log('Teams found:', teams.length);
        console.log('=== End My Teams Debug ===');

        res.json(teams);
    } catch (error) {
        console.error('Error fetching my teams:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get approved teams with their panel assignments
exports.getApprovedTeams = async (req, res) => {
    try {
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        console.log('Fetching approved teams for guide:', req.user.id, 'session:', req.sessionId);
        
        let teams = await Team.find({
            guidePreference: req.user.id,
            status: 'approved',
            ...sessionFilter
        })
        .populate({
            path: 'teamLeader',
            select: 'username name',
            model: 'User'
        })
        .populate({
            path: 'members',
            select: 'username name',
            model: 'User'
        })
        .populate({
            path: 'panel',
            select: 'name members',
            model: 'Panel'
        })
        .populate({
            path: 'vivaPanel',
            select: 'name members',
            model: 'Panel'
        });

        if ((!teams || teams.length === 0) && req.sessionId) {
            teams = await Team.find({
                guidePreference: req.user.id,
                status: 'approved'
            })
            .populate({
                path: 'teamLeader',
                select: 'username name',
                model: 'User'
            })
            .populate({
                path: 'members',
                select: 'username name',
                model: 'User'
            })
            .populate({
                path: 'panel',
                select: 'name members',
                model: 'Panel'
            })
            .populate({
                path: 'vivaPanel',
                select: 'name members',
                model: 'Panel'
            });
        }

        console.log('Found teams:', teams ? teams.length : 0);
        
        if (!teams || teams.length === 0) {
            return res.json([]); // Return empty array if no teams found
        }

        res.json(teams);
    } catch (error) {
        console.error('Error fetching approved teams:', error);
        res.status(500).json({ 
            message: 'Error fetching approved teams',
            error: error.message 
        });
    }
};

// Request time table for reviews
exports.requestTimeTable = async (req, res) => {
    try {
        const { startTime, endTime } = req.body;
        
        // Validate time inputs
        if (!startTime || !endTime) {
            return res.status(400).json({ message: 'Start time and end time are required' });
        }

        const guideId = req.user.id;

        // You might want to save this request to a TimeTable model or similar
        // For now, let's just log it or return a success message
        console.log(`Guide ${guideId} requested time table from ${startTime} to ${endTime}`);

        res.json({ message: 'Time table request submitted successfully!' });

    } catch (error) {
        console.error('Error submitting time table request:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get guide selection dates for public view
exports.getGuideSelectionDatesPublic = async (req, res) => {
    try {
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        const selectedProgramme = req.headers['x-selected-programme'] || (req.user ? req.user.programme : null);
        let cleanProg = String(selectedProgramme || 'B.E. CSE').trim();
        if (cleanProg.includes(',')) cleanProg = cleanProg.split(',')[0].trim();
        if (cleanProg.toLowerCase() === 'ug' || cleanProg === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            cleanProg = 'B.E. CSE';
        }

        let config = await Config.findOne({ programme: cleanProg, ...sessionFilter });
        if (!config) {
            config = await Config.findOne(sessionFilter);
        }
        if (!config) {
            config = await Config.findOne({ programme: cleanProg });
        }
        if (!config) {
            config = await Config.findOne();
        }
        res.json({
            startDate: config ? config.guideSelectionStartDate : null,
            endDate: config ? config.guideSelectionEndDate : null,
        });
    } catch (error) {
        console.error('Error fetching public guide selection dates:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get review schedules for a guide
exports.getGuideReviewSchedules = async (req, res) => {
    try {
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        let teams = await Team.find({
            guidePreference: guideId,
            status: 'approved',
            ...sessionFilter
        }).select('_id'); 

        if (teams.length === 0 && req.sessionId) {
            teams = await Team.find({
                guidePreference: guideId,
                status: 'approved'
            }).select('_id');
        }

        if (teams.length === 0) {
            return res.json([]); 
        }

        const teamIds = teams.map(team => team._id);

        const schedules = await TimeTable.find({
            team: { $in: teamIds },
            isNotified: true 
        })
        .populate({
            path: 'team',
            select: 'teamName teamLeader members guidePreference programme',
            populate: [
                { path: 'teamLeader', select: 'name username' },
                { path: 'members', select: 'name username' },
                { path: 'guidePreference', select: 'name username' }
            ]
        })
        .populate({
            path: 'panel',
            select: 'name members coordinator',
            populate: [
                { path: 'members', select: 'username name memberType' },
                { path: 'coordinator', select: 'username name' }
            ]
        });

        res.json(schedules);
    } catch (error) {
        console.error('Error fetching guide review schedules:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get assigned teams for a guide
exports.getAssignedTeams = async (req, res) => {
    try {
        const query = await buildTeamQuery(req);

        const teams = await Team.find(query)
            .populate('teamLeader', 'name username')
            .populate('members', 'name username');

        const teamIds = teams.map(t => t._id);
        const attQuery = { team: { $in: teamIds } };
        if (req.sessionId) attQuery.session = req.sessionId;
        let attendances = await Attendance.find(attQuery);
        if (req.sessionId && attendances.length === 0) {
            delete attQuery.session;
            attendances = await Attendance.find(attQuery);
        }
        const attendanceMap = {};
        attendances.forEach(att => {
            attendanceMap[att.team.toString()] = att.isLocked;
        });

        const teamsWithLockedStatus = teams.map(t => {
            const teamObj = t.toObject();
            teamObj.isAttendanceLocked = attendanceMap[t._id.toString()] || false;
            return teamObj;
        });

        res.json(teamsWithLockedStatus);
    } catch (error) {
        console.error('Error fetching assigned teams:', error);
        res.status(500).json({ message: 'Error fetching assigned teams' });
    }
};

// New dedicated endpoint to get all teams guided by the logged-in guide for marking
exports.getGuidedTeamsForMarking = async (req, res) => {
    try {
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        // Query strictly for teams where this guide is assigned and status is approved
        let teams = await Team.find({ guidePreference: guideId, status: 'approved', ...sessionFilter })
            .populate('teamLeader', 'name username rollNumber')
            .populate('members', 'name username rollNumber');

        if ((!teams || teams.length === 0) && req.sessionId) {
            teams = await Team.find({ guidePreference: guideId, status: 'approved' })
                .populate('teamLeader', 'name username rollNumber')
                .populate('members', 'name username rollNumber');
        }

        res.json(teams);
    } catch (error) {
        console.error('Error fetching guided teams for marking:', error);
        res.status(500).json({ message: 'Error fetching guided teams for marking' });
    }
};

// Get review period dates
exports.getReviewPeriodDatesPublic = async (req, res) => {
    try {
        const selectedProgramme = req.headers['x-selected-programme'] || (req.user ? req.user.programme : null);
        let cleanProg = String(selectedProgramme || 'B.E. CSE').trim();
        if (cleanProg.includes(',')) cleanProg = cleanProg.split(',')[0].trim();
        if (cleanProg.toLowerCase() === 'ug') {
            cleanProg = 'B.E. CSE';
        }

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        let config = await Config.findOne({ programme: cleanProg, ...sessionFilter });
        if (!config && req.sessionId) {
            config = await Config.findOne({ programme: cleanProg });
        }
        if (!config) {
            config = await Config.findOne(sessionFilter) || await Config.findOne();
        }
        if (!config) {
            return res.status(404).json({ message: 'Review period dates not set' });
        }
        res.json({
            startDate: config.reviewPeriodStartDate,
            endDate: config.reviewPeriodEndDate
        });
    } catch (error) {
        console.error('Error fetching review period dates:', error);
        res.status(500).json({ message: 'Error fetching review period dates' });
    }
};

// Get daily attendance for guide's teams
exports.getDailyAttendance = async (req, res) => {
    try {
        const query = await buildTeamQuery(req);

        const teams = await Team.find(query).select('_id');
        if (teams.length === 0) {
            return res.json({});
        }
        const teamIds = teams.map(t => t._id);

        const attQuery = { team: { $in: teamIds } };
        if (req.sessionId) attQuery.session = req.sessionId;
        let attendanceRecords = await Attendance.find(attQuery);
        if (req.sessionId && attendanceRecords.length === 0) {
            delete attQuery.session;
            attendanceRecords = await Attendance.find(attQuery);
        }

        // Build the list of review keys dynamically from config
        const programme = req.headers['x-selected-programme'] || (req.user ? req.user.programme : null);
        const { validSlotTypes } = await getReviewSettings(programme, req.sessionId);

        const formattedAttendance = {};
        for (const record of attendanceRecords) {
            for (const studentAtt of record.studentAttendances) {
                const studentId = studentAtt.student.toString();
                const attEntry = {};
                
                // Loop through the valid slot configurations ('review1', 'viva', etc.)
                for (const key of validSlotTypes) {
                    // Look inside the new assessments array for an object with a matching name
                    const matchingAssessment = studentAtt.assessments.find(
                        (asm) => asm.name === key
                    );

                    // If it exists, use its isPresent value; otherwise, default to false
                    attEntry[key] = matchingAssessment ? matchingAssessment.isPresent : false;
                }
                
                formattedAttendance[studentId] = attEntry;
            }
        }

        const formattedReviewDates = {};
        for (const record of attendanceRecords) {
            const teamIdStr = record.team.toString();
            formattedReviewDates[teamIdStr] = {};
            if (record.reviewDates && Array.isArray(record.reviewDates)) {
                for (const rd of record.reviewDates) {
                    if (rd.date) {
                        const d = new Date(rd.date);
                        const offset = d.getTimezoneOffset();
                        const localTime = new Date(d.getTime() - (offset * 60 * 1000));
                        const formatted = localTime.toISOString().slice(0, 16);
                        formattedReviewDates[teamIdStr][rd.name] = formatted;
                    }
                }
            }
        }

        res.json({
            attendanceData: formattedAttendance,
            reviewDates: formattedReviewDates
        });
    } catch (error) {
        console.error('Error fetching attendance:', error);
        res.status(500).json({ message: 'Error fetching attendance' });
    }
};

// Upload daily attendance
exports.uploadAttendance = async (req, res) => {
    try {
        const { teamId, studentAttendances, reviewDates } = req.body;
        const userId = req.user.id;
        const role = req.user.role;
        const subRoles = req.user.roles || [];

        const isPanelOrCoordinatorOrAdmin = 
            role === 'panel' || 
            role === 'coordinator' || 
            role === 'admin' ||
            subRoles.some(r => r.role === 'panel' || r.role === 'coordinator' || r.role === 'admin');

        if (!isPanelOrCoordinatorOrAdmin) {
            return res.status(403).json({ message: 'Forbidden: Guides are not authorized to mark attendance.' });
        }

        const team = await Team.findOne({ _id: teamId, status: 'approved' });
        if (!team) {
            return res.status(404).json({ message: 'Team not found or not approved.' });
        }
        
        const attendanceSession = req.sessionId || team.session || null;
        await Attendance.findOneAndUpdate(
            { team: teamId },
            {
                $set: {
                    studentAttendances: studentAttendances, 
                    reviewDates: reviewDates || [],
                    guide: userId,
                    ...(attendanceSession ? { session: attendanceSession } : {})
                }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        res.json({ message: 'Attendance uploaded successfully' });
    } catch (error) {
        console.error('Error uploading attendance:', error);
        res.status(500).json({ message: 'Error uploading attendance' });
    }
};

// Lock attendance for a team
exports.lockAttendance = async (req, res) => {
    try {
        const { teamId } = req.body;
        const userId = req.user.id;
        const role = req.user.role;
        const subRoles = req.user.roles || [];

        const isAuthorized = 
            role === 'coordinator' || 
            role === 'admin' ||
            subRoles.some(r => r.role === 'coordinator' || r.role === 'admin');

        if (!isAuthorized) {
            return res.status(403).json({ message: 'Forbidden: Only coordinators and admins can lock attendance.' });
        }

        const team = await Team.findById(teamId);
        if (!team) {
            return res.status(404).json({ message: 'Team not found.' });
        }

        const attendanceSession = req.sessionId || team.session || null;
        await Attendance.findOneAndUpdate(
            { team: teamId },
            {
                $set: {
                    isLocked: true,
                    ...(attendanceSession ? { session: attendanceSession } : {})
                },
                $setOnInsert: {
                    guide: userId,
                    studentAttendances: []
                }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        res.json({ message: 'Attendance locked successfully' });
    } catch (error) {
        console.error('Error locking attendance:', error);
        res.status(500).json({ message: 'Error locking attendance' });
    }
};

// Unlock attendance for a team
exports.unlockAttendance = async (req, res) => {
    try {
        const { teamId } = req.body;
        const userId = req.user.id;
        const role = req.user.role;
        const subRoles = req.user.roles || [];

        const isAuthorized = 
            role === 'admin' ||
            subRoles.some(r => r.role === 'admin');

        if (!isAuthorized) {
            return res.status(403).json({ message: 'Forbidden: Only administrators can unlock attendance.' });
        }

        const team = await Team.findById(teamId);
        if (!team) {
            return res.status(404).json({ message: 'Team not found.' });
        }

        const attendanceSession = req.sessionId || team.session || null;
        await Attendance.findOneAndUpdate(
            { team: teamId },
            {
                $set: {
                    isLocked: false,
                    ...(attendanceSession ? { session: attendanceSession } : {})
                },
                $setOnInsert: {
                    guide: userId,
                    studentAttendances: []
                }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        res.json({ message: 'Attendance unlocked successfully' });
    } catch (error) {
        console.error('Error unlocking attendance:', error);
        res.status(500).json({ message: 'Error unlocking attendance' });
    }
};

// Submit marks for a team (Guide)
exports.submitMarks = async (req, res) => {
    try {
        const { teamId, studentId, components, slotType } = req.body;

        const programme = req.headers['x-selected-programme'] || (req.user ? req.user.programme : null);
        const { validSlotTypes } = await getReviewSettings(programme, req.sessionId);
        if (!slotType || !validSlotTypes.includes(slotType)) {
            return res.status(400).json({ message: `Invalid or missing slotType. Expected one of: ${validSlotTypes.join(', ')}.` });
        }

        if (!Array.isArray(components) || components.length === 0) {
            return res.status(400).json({ message: 'components array is required and must not be empty.' });
        }

        const guideId = req.user.id;

        const team = await Team.findOne({ _id: teamId, guidePreference: guideId });
        if (!team) {
            return res.status(403).json({ message: 'Unauthorized: You are not the guide for this team.' });
        }

        // Check if student is either a team member or the team leader
        const isTeamMember = team.members.includes(studentId);
        const isTeamLeader = team.teamLeader && team.teamLeader.toString() === studentId;
        
        if (!isTeamMember && !isTeamLeader) {
            return res.status(400).json({ message: 'Student is not a member of this team.' });
        }

        const totalMarks = components.reduce((sum, c) => sum + (Number(c.value) || 0), 0);

        // Fetch the marking scheme to compute percentage
        const MarkingScheme = require('../models/MarkingScheme');
        const targetSession = req.sessionId || team.session;
        const sessionFilter = targetSession ? { session: targetSession } : {};
        let percentage = null;
        const panelId = team.panel;
        if (panelId) {
            let scheme = await MarkingScheme.findOne({ panel: panelId, slotType, evaluatorType: 'guide', ...sessionFilter });
            if (!scheme && targetSession) {
                scheme = await MarkingScheme.findOne({ panel: panelId, slotType, evaluatorType: 'guide' });
            }
            if (scheme && scheme.components.length > 0) {
                const maxTotal = scheme.components.reduce((sum, c) => sum + c.maxMarks, 0);
                if (maxTotal > 0) percentage = (totalMarks / maxTotal) * 100;
            }
        }

        const mark = await Mark.findOneAndUpdate(
            { 
                student: studentId, 
                team: teamId, 
                markedBy: guideId, 
                slotType,
                ...(targetSession ? { session: targetSession } : {})
            },
            {
                components: components.map(c => ({ name: c.name, value: Number(c.value) })),
                totalMarks,
                percentage,
                role: 'guide',
                slotType,
                ...(targetSession ? { session: targetSession } : {}),
                updatedAt: Date.now()
            },
            { upsert: true, new: true, setDefaultsOnInsert: true, overwrite: false }
        );

        res.json({ message: 'Marks submitted successfully', mark });
    } catch (error) {
        console.error('Error submitting marks:', error);
        res.status(500).json({ message: 'Failed to submit marks' });
    }
};

// Get marks for teams assigned to the guide
exports.getMarks = async (req, res) => {
    try {
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        let teams = await Team.find({ guidePreference: guideId, status: 'approved', ...sessionFilter }).select('_id');
        if (teams.length === 0 && req.sessionId) {
            teams = await Team.find({ guidePreference: guideId, status: 'approved' }).select('_id');
        }
        const teamIds = teams.map(team => team._id);

        const marks = await Mark.find({ team: { $in: teamIds }, markedBy: guideId, ...sessionFilter });

        const formattedMarks = {};
        marks.forEach(mark => {
            if (mark.student && mark.slotType) {
                const studentId = mark.student.toString();
                if (!formattedMarks[studentId]) formattedMarks[studentId] = {};
                formattedMarks[studentId][mark.slotType] = {
                    components: mark.components || [],
                    totalMarks: mark.totalMarks,
                    percentage: mark.percentage,
                };
            }
        });

        res.json(formattedMarks);
    } catch (error) {
        console.error('Error fetching marks:', error);
        res.status(500).json({ message: 'Failed to fetch marks' });
    }
};

// Final report routes
exports.getReportsForGuide = async (req, res) => {
    try {
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        let teams = await Team.find({ guidePreference: guideId, status: 'approved', ...sessionFilter }).select('_id');
        if (teams.length === 0 && req.sessionId) {
            teams = await Team.find({ guidePreference: guideId, status: 'approved' }).select('_id');
        }
        const teamIds = teams.map(team => team._id);

        const reportFilter = { team: { $in: teamIds } };
        if (req.sessionId) reportFilter.session = req.sessionId;

        let reports = await FinalReport.find(reportFilter).populate({
            path: 'team',
            select: 'teamName teamLeader members programme session', 
            populate: {
                path: 'teamLeader members',
                select: 'name username'
            }
        });

        if ((!reports || reports.length === 0) && req.sessionId) {
            reports = await FinalReport.find({ team: { $in: teamIds } }).populate({
                path: 'team',
                select: 'teamName teamLeader members programme session', 
                populate: {
                    path: 'teamLeader members',
                    select: 'name username'
                }
            });
        }
        
        res.json(reports);
    } catch (error) {
        console.error('Error fetching reports for guide:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.approveReport = async (req, res) => {
    try {
        const { reportId } = req.params;
        const guideId = req.user.id;

        const report = await FinalReport.findById(reportId).populate('team');
        if (!report) {
            return res.status(404).json({ message: 'Report not found' });
        }

        if (report.team.guidePreference.toString() !== guideId) {
            return res.status(403).json({ message: 'You are not authorized to approve this report' });
        }

        report.status = 'approved';
        report.approvedBy = guideId;
        await report.save();

        res.json({ message: 'Report approved successfully', report });
    } catch (error) {
        console.error('Error approving report:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.rejectReport = async (req, res) => {
    try {
        const { reportId } = req.params;
        const { remarks } = req.body;
        const guideId = req.user.id;

        const report = await FinalReport.findById(reportId).populate('team');
        if (!report) {
            return res.status(404).json({ message: 'Report not found' });
        }

        if (report.team.guidePreference.toString() !== guideId) {
            return res.status(403).json({ message: 'You are not authorized to reject this report' });
        }

        const rejectTime = new Date();
        report.status = 'rejected';
        report.approvedBy = null;
        report.remarks = remarks || '';
        report.rejectedAt = rejectTime;

        if (!report.rejections) {
            report.rejections = [];
        }
        report.rejections.push({
            fileName: report.fileName,
            filePath: report.filePath,
            remarks: remarks || '',
            rejectedAt: rejectTime
        });

        await report.save();

        res.json({ message: 'Report rejected successfully', report });
    } catch (error) {
        console.error('Error rejecting report:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.downloadReport = async (req, res) => {
    try {
        const { reportId } = req.params;
        const guideId = req.user.id;

        const report = await FinalReport.findById(reportId).populate('team');
        if (!report) {
            return res.status(404).json({ message: 'Report not found' });
        }

        if (report.team.guidePreference.toString() !== guideId) {
            return res.status(403).json({ message: 'You are not authorized to download this report' });
        }

        const filePath = path.join(__dirname, '..', report.filePath);
        if (fs.existsSync(filePath)) {
            res.download(filePath, report.fileName);
        } else {
            res.status(404).json({ message: 'File not found' });
        }
    } catch (error) {
        console.error('Error downloading report:', error);
        res.status(500).json({ message: 'Server error' });
    }
}; 
exports.getGuideCapacity = async (req, res) => {
    try {
        const guideId = req.user.id; 
        const {
            buildDesignationLimitMap,
            getTeamCountsByGuideIds,
            resolveGuideLimitStatus
        } = require('../utils/guideTeamLimit');

        // 1. Fetch the guide user object from the database
        const guide = await User.findById(guideId);
        if (!guide) {
            return res.status(404).json({ message: 'Guide profile not found.' });
        }
        const designation = guide.designation || null;

        // 2. Compute limits for UG and PG separately using session
        const targetSession = req.sessionId || null;
        const limitMapUG = await buildDesignationLimitMap('UG', targetSession);
        const countMapUG = await getTeamCountsByGuideIds([guide._id], 'UG', targetSession);
        const currentApprovedUG = countMapUG.get(guide._id.toString()) || 0;
        const limitStatusUG = resolveGuideLimitStatus(guide, currentApprovedUG, limitMapUG);

        const limitMapPG = await buildDesignationLimitMap('PG', targetSession);
        const countMapPG = await getTeamCountsByGuideIds([guide._id], 'PG', targetSession);
        const currentApprovedPG = countMapPG.get(guide._id.toString()) || 0;
        const limitStatusPG = resolveGuideLimitStatus(guide, currentApprovedPG, limitMapPG);

        // 3. Return everything safely to the frontend container
        return res.status(200).json({ 
            designation: designation,
            ugApprovedCount: currentApprovedUG,
            ugMaxTeams: limitStatusUG.teamLimit !== null ? limitStatusUG.teamLimit : 0,
            pgApprovedCount: currentApprovedPG,
            pgMaxTeams: limitStatusPG.teamLimit !== null ? limitStatusPG.teamLimit : 0,
            // Legacy fallbacks so old UI features don't crash
            approvedCount: currentApprovedUG + currentApprovedPG,
            maxTeams: (limitStatusUG.teamLimit || 0) + (limitStatusPG.teamLimit || 0)
        });
    } catch (err) {
        console.error('Error in getGuideCapacity:', err);
        return res.status(500).json({ message: 'Server Error' });
    }
};

// Get all panels that have allocations for this guide's teams
exports.getGuideAssignedPanels = async (req, res) => {
    try {
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        let teams = await Team.find({ guidePreference: guideId, ...sessionFilter }).select('panel vivaPanel');
        if (teams.length === 0 && req.sessionId) {
            teams = await Team.find({ guidePreference: guideId }).select('panel vivaPanel');
        }
        
        const panelIds = new Set();
        teams.forEach(t => {
            if (t.panel) panelIds.add(t.panel.toString());
        });
        
        const panels = await Panel.find({ _id: { $in: Array.from(panelIds) }, panelType: { $ne: 'viva' } })
            .select('name panelType coordinator members programme session')
            .populate('coordinator', 'name username')
            .populate('members', 'name username');
            
        res.json(panels);
    } catch (error) {
        console.error('Error fetching guide assigned panels:', error);
        res.status(500).json({ message: 'Server error fetching panels' });
    }
};

// Get all slots for a panel and all teams for this guide on this panel
exports.getPanelSlotsForGuide = async (req, res) => {
    try {
        const { panelId } = req.params;
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        
        let slots = await TimeTable.find({ panel: panelId, ...sessionFilter })
            .populate({
                path: 'team',
                select: 'teamName guidePreference',
                populate: {
                    path: 'guidePreference',
                    select: 'name'
                }
            })
            .sort({ date: 1, startTime: 1 });

        if ((!slots || slots.length === 0) && req.sessionId) {
            slots = await TimeTable.find({ panel: panelId })
                .populate({
                    path: 'team',
                    select: 'teamName guidePreference',
                    populate: {
                        path: 'guidePreference',
                        select: 'name'
                    }
                })
                .sort({ date: 1, startTime: 1 });
        }
            
        let myTeams = await Team.find({ 
            guidePreference: guideId,
            ...sessionFilter,
            $or: [{ panel: panelId }, { vivaPanel: panelId }]
        }).select('teamName programme session');

        if ((!myTeams || myTeams.length === 0) && req.sessionId) {
            myTeams = await Team.find({ 
                guidePreference: guideId,
                $or: [{ panel: panelId }, { vivaPanel: panelId }]
            }).select('teamName programme session');
        }
        
        res.json({ slots, myTeams });
    } catch (error) {
        console.error('Error fetching panel slots for guide:', error);
        res.status(500).json({ message: 'Server error fetching panel slots' });
    }
};

// Save guide's assignments/unassignments for a panel
exports.savePanelSlotAssignments = async (req, res) => {
    try {
        const { panelId, assignments } = req.body;
        const guideId = req.user.id;
        
        if (!panelId || !Array.isArray(assignments)) {
            return res.status(400).json({ message: 'Invalid request data' });
        }
        
        const panel = await Panel.findById(panelId);
        if (!panel) {
            return res.status(404).json({ message: 'Panel not found' });
        }

        // ── Seniority queue gate check ───────────────────────────────────────
        // Determine which slotType the guide is trying to assign
        // (infer from the first assignment's slot, or accept as a body field)
        const slotTypeToCheck = req.body.slotType || null;
        if (slotTypeToCheck) {
            const queue = await SlotAssignmentQueue.findOne({ panel: panelId, slotType: slotTypeToCheck });
            if (queue && queue.guideOrder && queue.guideOrder.length > 0) {
                // Guides at the current level
                const currentLevelGuideIds = (queue.guideOrder[queue.currentLevel] || []).map(id => id.toString());
                if (!currentLevelGuideIds.includes(guideId)) {
                    // Find this guide's position
                    let guideLevel = -1;
                    for (let i = 0; i < queue.guideOrder.length; i++) {
                        if (queue.guideOrder[i].some(id => id.toString() === guideId)) {
                            guideLevel = i;
                            break;
                        }
                    }
                    if (guideLevel === -1) {
                        // Guide is not in the queue at all — still allow (backward compat)
                    } else {
                        return res.status(403).json({
                            message: 'It is not your turn yet. Please wait for the more senior guides to confirm their allocations.',
                            myQueuePosition: guideLevel + 1,
                            currentQueuePosition: queue.currentLevel + 1
                        });
                    }
                }
            }
        }
        
        for (const assign of assignments) {
            const { slotId, teamId } = assign;
            
            const slot = await TimeTable.findById(slotId);
            if (!slot || slot.panel.toString() !== panelId) {
                return res.status(400).json({ message: `Slot ${slotId} not found or does not belong to the selected panel.` });
            }
            
            if (teamId) {
                const team = await Team.findById(teamId);
                if (!team) {
                    return res.status(404).json({ message: `Team ${teamId} not found.` });
                }
                
                if (team.guidePreference.toString() !== guideId) {
                    return res.status(403).json({ message: `You are not authorized to assign team ${team.teamName}.` });
                }
                
                slot.team = teamId;
                slot.name = `${slot.slotType} for ${team.teamName}`;
                slot.description = `${slot.slotType} scheduled by guide`;
            } else {
                if (slot.team) {
                    const currentTeam = await Team.findById(slot.team);
                    if (currentTeam && currentTeam.guidePreference.toString() !== guideId) {
                        return res.status(403).json({ message: `You are not authorized to remove assignment for team ${currentTeam.teamName}.` });
                    }
                }
                await TimeTable.findByIdAndUpdate(slotId, {
                    $unset: { team: '' },
                    $set: {
                        name: `${slot.slotType} (Free)`,
                        description: `${slot.slotType} free slot created by coordinator`
                    }
                });
                continue;
            }
            
            await slot.save();
        }
        
        res.json({ message: 'Assignments saved successfully!' });
    } catch (error) {
        console.error('Error saving slot assignments for guide:', error);
        res.status(500).json({ message: 'Server error saving assignments' });
    }
};

// Guide: Get queue status for a panel + slotType (lightweight, for polling)
exports.getQueueStatus = async (req, res) => {
    try {
        const { panelId } = req.params;
        const { slotType } = req.query;
        const guideId = req.user.id;

        const queue = await SlotAssignmentQueue.findOne({ panel: panelId, slotType });
        if (!queue || !queue.guideOrder || queue.guideOrder.length === 0) {
            // No queue exists yet — allow freely
            return res.json({
                hasQueue: false,
                myTurn: true,
                queueComplete: false,
                currentGuides: [],
                myPosition: null,
                totalLevels: 0
            });
        }

        const currentLevel = queue.currentLevel;
        const totalLevels = queue.guideOrder.length;
        const queueComplete = currentLevel >= totalLevels;

        // Find this guide's level
        let myLevel = -1;
        for (let i = 0; i < totalLevels; i++) {
            if (queue.guideOrder[i].some(id => id.toString() === guideId)) {
                myLevel = i;
                break;
            }
        }

        if (myLevel === -1) {
            // Guide is not in this queue
            return res.json({
                hasQueue: true,
                myTurn: false,
                notInQueue: true,
                queueComplete,
                currentLevel,
                totalLevels
            });
        }

        const myTurn = !queueComplete && myLevel === currentLevel;

        // Fetch names for current level guides
        const currentLevelGuideIds = queueComplete ? [] : (queue.guideOrder[currentLevel] || []);
        const currentGuideUsers = await User.find({ _id: { $in: currentLevelGuideIds } }).select('name seniority');

        // Whether this guide has already confirmed at current level
        const alreadyConfirmed = queue.confirmedAtCurrentLevel.some(id => id.toString() === guideId);

        return res.json({
            hasQueue: true,
            myTurn,
            queueComplete,
            myPosition: myLevel + 1,
            currentLevel: currentLevel + 1,
            totalLevels,
            alreadyConfirmed,
            currentGuides: currentGuideUsers.map(u => ({ name: u.name, seniority: u.seniority }))
        });
    } catch (error) {
        console.error('Error fetching queue status:', error);
        res.status(500).json({ message: 'Server error fetching queue status' });
    }
};

// Guide: Confirm their slot allocations and advance the queue
exports.confirmSlotAssignments = async (req, res) => {
    try {
        const { panelId, slotType } = req.body;
        const guideId = req.user.id;

        if (!panelId || !slotType) {
            return res.status(400).json({ message: 'panelId and slotType are required.' });
        }

        const queue = await SlotAssignmentQueue.findOne({ panel: panelId, slotType });
        if (!queue) {
            return res.json({ message: 'No queue found. Confirmation recorded.', queueComplete: true });
        }

        const currentLevel = queue.currentLevel;
        const totalLevels = queue.guideOrder.length;

        if (currentLevel >= totalLevels) {
            return res.json({ message: 'Queue is already complete.', queueComplete: true });
        }

        // Verify this guide is at the current level
        const currentLevelGuideIds = queue.guideOrder[currentLevel].map(id => id.toString());
        if (!currentLevelGuideIds.includes(guideId)) {
            return res.status(403).json({ message: 'It is not your turn to confirm.' });
        }

        // Add guide to confirmedAtCurrentLevel if not already there
        if (!queue.confirmedAtCurrentLevel.some(id => id.toString() === guideId)) {
            queue.confirmedAtCurrentLevel.push(guideId);
            queue.allConfirmedGuides.push(guideId);
        }

        // Check if ALL guides at current level have confirmed
        const allConfirmed = currentLevelGuideIds.every(id =>
            queue.confirmedAtCurrentLevel.some(cid => cid.toString() === id)
        );

        if (allConfirmed) {
            // Advance to next level
            queue.currentLevel += 1;
            queue.confirmedAtCurrentLevel = [];

            // Auto-advance past levels with no pending teams
            while (queue.currentLevel < totalLevels) {
                const nextLevelIds = queue.guideOrder[queue.currentLevel].map(id => id.toString());
                const teamsAtLevel = await Team.find({
                    guidePreference: { $in: nextLevelIds },
                    panel: panelId
                }).select('_id');

                if (teamsAtLevel.length === 0) {
                    queue.currentLevel += 1;
                    continue;
                }

                const assignedCount = await TimeTable.countDocuments({
                    panel: panelId,
                    slotType,
                    team: { $in: teamsAtLevel.map(t => t._id) }
                });

                if (assignedCount >= teamsAtLevel.length) {
                    queue.currentLevel += 1;
                } else {
                    break;
                }
            }
        }

        await queue.save();

        const newQueueComplete = queue.currentLevel >= totalLevels;
        const newCurrentLevel = Math.min(queue.currentLevel, totalLevels - 1);
        const nextGuideIds = newQueueComplete ? [] : (queue.guideOrder[queue.currentLevel] || []);
        const nextGuides = await User.find({ _id: { $in: nextGuideIds } }).select('name seniority');

        return res.json({
            message: allConfirmed
                ? (newQueueComplete ? 'All guides have confirmed. Slot allocation is complete!' : 'Your level confirmed. Next guide(s) can now assign slots.')
                : 'Your confirmation recorded. Waiting for other guides at your seniority level.',
            queueComplete: newQueueComplete,
            allConfirmedAtLevel: allConfirmed,
            currentLevel: queue.currentLevel + 1,
            totalLevels,
            nextGuides: nextGuides.map(u => ({ name: u.name, seniority: u.seniority }))
        });
    } catch (error) {
        console.error('Error confirming slot assignments:', error);
        res.status(500).json({ message: 'Server error confirming assignments' });
    }
};

// Guide: Get attendance data for all approved teams guided by this guide
exports.getTeamAttendanceForGuide = async (req, res) => {
    try {
        const Config = require('../models/Config');
        const { getReviewSettings, resolveStageHours } = require('../utils/reviewSettings');
        const guideId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        const rawProgramme = req.headers['x-selected-programme'] || req.query.programme || req.user.programme;
        let programme = rawProgramme ? String(rawProgramme).trim() : null;
        if (programme && (programme.includes(','))) programme = programme.split(',')[0].trim();
        if (programme && (programme.toLowerCase() === 'ug' || programme === 'B.E COMPUTER SCIENCE AND ENGINEERING')) {
            programme = 'B.E. CSE';
        }

        const teamQuery = {
            guidePreference: guideId,
            status: 'approved',
            ...sessionFilter
        };
        if (programme) {
            teamQuery.programme = programme;
        }

        const teams = await Team.find(teamQuery)
            .populate('teamLeader', 'username name')
            .populate('members', 'username name')
            .populate('panel', 'name')
            .sort({ teamName: 1 });

        // Cache review settings + config hours per programme
        const progSettingsCache = {};
        const loadProgConfig = async (prog) => {
            const key = prog || 'B.E. CSE';
            if (progSettingsCache[key]) return progSettingsCache[key];

            const settings = await getReviewSettings(key, req.sessionId);
            const configQuery = { programme: key };
            if (req.sessionId) configQuery.session = req.sessionId;
            let config = await Config.findOne(configQuery);
            if (!config && req.sessionId) {
                config = await Config.findOne({ programme: key });
            }

            const { stageHours, totalHours } = resolveStageHours(
                config?.reviewAttendanceHours,
                settings.validSlotTypes,
                config?.totalAttendanceHours || 0
            );

            progSettingsCache[key] = {
                ...settings,
                reviewAttendanceHours: stageHours,
                totalAttendanceHours: totalHours
            };
            return progSettingsCache[key];
        };

        const targetProg = programme || (teams.length > 0 ? teams[0].programme : 'B.E. CSE');
        const primarySettings = await loadProgConfig(targetProg);

        const teamIds = teams.map(t => t._id);
        const attQuery = { team: { $in: teamIds } };
        if (req.sessionId) attQuery.session = req.sessionId;
        let attendanceRecords = await Attendance.find(attQuery);
        if (attendanceRecords.length === 0 && req.sessionId) {
            attendanceRecords = await Attendance.find({ team: { $in: teamIds } });
        }

        const attMap = {};
        attendanceRecords.forEach(att => {
            attMap[att.team.toString()] = att;
        });

        const buildStudentEntry = (userObj, att, progInfo, isLeader) => {
            const sa = att?.studentAttendances?.find(s => s.student.toString() === userObj._id.toString());
            const { stageHours: reviewHours, totalHours: attendedHours } = resolveStageHours(
                sa?.reviewHours,
                progInfo.validSlotTypes,
                sa ? (sa.attendedHours || 0) : 0
            );
            const percentage = progInfo.totalAttendanceHours > 0
                ? Math.min(100, Number(((attendedHours / progInfo.totalAttendanceHours) * 100).toFixed(2)))
                : (sa?.attendancePercentage || 0);
            return {
                studentId: userObj._id,
                username: userObj.username,
                name: userObj.name,
                isLeader,
                reviewHours,
                attendedHours,
                attendancePercentage: percentage
            };
        };

        const formattedTeams = [];
        for (const team of teams) {
            const att = attMap[team._id.toString()];
            const progInfo = await loadProgConfig(team.programme || targetProg);
            const students = [];

            if (team.teamLeader) {
                students.push(buildStudentEntry(team.teamLeader, att, progInfo, true));
            }
            if (Array.isArray(team.members)) {
                team.members.forEach(m => {
                    students.push(buildStudentEntry(m, att, progInfo, false));
                });
            }

            formattedTeams.push({
                _id: team._id,
                teamName: team.teamName,
                programme: team.programme,
                panel: team.panel ? { _id: team.panel._id, name: team.panel.name } : null,
                validSlotTypes: progInfo.validSlotTypes,
                reviewAttendanceHours: progInfo.reviewAttendanceHours,
                totalAttendanceHours: progInfo.totalAttendanceHours,
                students,
                lastUpdated: att?.lastUpdated || null
            });
        }

        res.json({
            success: true,
            numReviews: primarySettings.numReviews,
            vivaRequired: primarySettings.vivaRequired,
            review0Required: primarySettings.review0Required,
            validSlotTypes: primarySettings.validSlotTypes,
            reviewAttendanceHours: primarySettings.reviewAttendanceHours,
            totalAttendanceHours: primarySettings.totalAttendanceHours,
            programme: targetProg,
            teams: formattedTeams
        });
    } catch (error) {
        console.error('Error fetching team attendance for guide:', error);
        res.status(500).json({ message: 'Server error fetching team attendance' });
    }
};

// Guide: Update/save attendance hours (per-review and total) for a specific team
exports.saveTeamAttendanceForGuide = async (req, res) => {
    try {
        const Config = require('../models/Config');
        const { getReviewSettings, toPlainHoursMap, resolveStageHours } = require('../utils/reviewSettings');
        const guideId = req.user.id;
        const { teamId, studentAttendances } = req.body;

        if (!teamId || !Array.isArray(studentAttendances)) {
            return res.status(400).json({ message: 'teamId and studentAttendances array are required.' });
        }

        const team = await Team.findById(teamId);
        if (!team) {
            return res.status(404).json({ message: 'Team not found.' });
        }

        // Verify authorization: guide must be assigned to this team (unless admin)
        if (req.user.role !== 'admin' && String(team.guidePreference) !== String(guideId)) {
            return res.status(403).json({ message: 'Forbidden: You are not the assigned guide for this team.' });
        }

        const sessionToUse = req.sessionId || team.session;
        const { validSlotTypes } = await getReviewSettings(team.programme, sessionToUse);

        // Retrieve totalAttendanceHours & per-review benchmark hours from Config
        const configQuery = { programme: team.programme };
        if (sessionToUse) configQuery.session = sessionToUse;

        let config = await Config.findOne(configQuery);
        if (!config && sessionToUse) {
            config = await Config.findOne({ programme: team.programme });
        }
        const { totalHours: totalAttendanceHours } = resolveStageHours(
            config?.reviewAttendanceHours,
            validSlotTypes,
            config ? (config.totalAttendanceHours || 0) : 0
        );

        let attendance = await Attendance.findOne({ team: teamId });
        if (!attendance) {
            attendance = new Attendance({
                team: teamId,
                guide: guideId,
                session: sessionToUse || null,
                totalHours: totalAttendanceHours,
                studentAttendances: []
            });
        } else {
            attendance.guide = guideId;
            attendance.totalHours = totalAttendanceHours;
            if (sessionToUse && !attendance.session) {
                attendance.session = sessionToUse;
            }
        }

        // Merge or insert student attendances
        for (const input of studentAttendances) {
            const studentId = input.studentId || input.student;
            const existingIndex = attendance.studentAttendances.findIndex(sa => String(sa.student) === String(studentId));
            const existingSa = existingIndex > -1 ? attendance.studentAttendances[existingIndex] : null;
            let updatedReviewHours = toPlainHoursMap(existingSa?.reviewHours);
            let parsedHours = 0;

            if (input.reviewHours && typeof input.reviewHours === 'object' && !Array.isArray(input.reviewHours)) {
                for (const slot of validSlotTypes) {
                    const rawVal = input.reviewHours[slot];
                    const num = rawVal === '' || rawVal === undefined || rawVal === null ? 0 : Number(rawVal);
                    if (isNaN(num) || num < 0) {
                        return res.status(400).json({ message: `Attended hours for ${slot} must be a valid non-negative number.` });
                    }
                    updatedReviewHours[slot] = num;
                    parsedHours += num;
                }
            } else {
                parsedHours = Math.max(0, Number(input.attendedHours || 0));
            }

            const percentage = totalAttendanceHours > 0
                ? Math.min(100, Number(((parsedHours / totalAttendanceHours) * 100).toFixed(2)))
                : 0;

            if (existingIndex > -1) {
                attendance.studentAttendances[existingIndex].reviewHours = updatedReviewHours;
                attendance.studentAttendances[existingIndex].attendedHours = parsedHours;
                attendance.studentAttendances[existingIndex].attendancePercentage = percentage;
            } else {
                attendance.studentAttendances.push({
                    student: studentId,
                    reviewHours: updatedReviewHours,
                    attendedHours: parsedHours,
                    attendancePercentage: percentage,
                    assessments: []
                });
            }
        }

        attendance.markModified('studentAttendances');
        attendance.lastUpdated = Date.now();
        await attendance.save();

        res.json({
            success: true,
            message: `Attendance for ${team.teamName} updated successfully.`,
            attendance
        });
    } catch (error) {
        console.error('Error saving team attendance for guide:', error);
        res.status(500).json({ message: 'Server error saving team attendance' });
    }
};
const Panel = require('../models/Panel');
const TeamPanelAssignment = require('../models/TeamPanelAssignment')
const User = require('../models/User');
const TimeTable = require('../models/TimeTable');
const Attendance = require('../models/Attendance');
const Team = require('../models/Team');
const Config = require('../models/Config');
const Mark = require('../models/Mark');
const InstructionTemplate = require('../models/InstructionTemplate'); 
const SlotAssignmentQueue = require('../models/SlotAssignmentQueue');
const { getReviewSettings } = require('../utils/reviewSettings');
const normalizeProgramme = (prog) => {
    if (!prog) return 'B.E. CSE';
    let clean = String(prog).trim();
    if (clean.includes(',')) {
        clean = clean.split(',')[0].trim();
    }
    if (clean.toLowerCase() === 'ug' || clean === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
        return 'B.E. CSE';
    }
    return clean;
};

const getCoordinatorPanel = async (req, programme) => {
    const coordinatorId = req.user.id;
    const selectedPanelId = req.headers['x-selected-panel-id'];
    const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
    const mongoose = require('mongoose');
    
    let panel;
    if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
        panel = await Panel.findOne({
            _id: selectedPanelId,
            panelType: 'review',
            ...sessionFilter,
            $or: [
                { coordinator: coordinatorId },
                { assistantCoordinators: coordinatorId }
            ]
        });
    }
    if (!panel) {
        panel = await Panel.findOne({
            panelType: 'review',
            ...sessionFilter,
            $or: [
                { coordinator: coordinatorId },
                { assistantCoordinators: coordinatorId }
            ],
            programme
        });
    }
    return panel;
};
exports.getAllPanels = async (req, res) => {
    try {
        // Support filtering by panelType query param
        const filter = {};
        if (req.query.panelType && ['review', 'viva'].includes(req.query.panelType)) {
            filter.panelType = req.query.panelType;
        }
        if (req.query.programme) {
            filter.programme = req.query.programme;
        }
        if (req.sessionId) {
            filter.session = req.sessionId;
        }

        // 1. Fetch panels and fully populate relational documents
        const panels = await Panel.find(filter)
            .populate({
                path: 'members',
                select: 'username role memberType name'
            })
            .populate({
                path: 'coordinator',
                select: 'username name'
            })
            .populate({
                path: 'assistantCoordinators',
                select: 'username name role memberType' // Fixes the missing name string issue
            });

        // 2. Sort the panels numerically by name
        panels.sort((a, b) => {
            // Extract number from name like "Panel 1" or "Viva Panel 1"
            const extractNum = (name) => {
                const match = name.match(/(\d+)/);
                return match ? Number(match[1]) : 0;
            };
            return extractNum(a.name) - extractNum(b.name);
        });

        // 3. Look up team count assignments from TeamPanelAssignment (for review) or Team (for viva)
        const Team = require('../models/Team');
        const panelsWithTeamCount = await Promise.all(
            panels.map(async (panel) => {
                let teamCount = 0;
                if (panel.panelType === 'viva') {
                    teamCount = await Team.countDocuments({ vivaPanel: panel._id });
                } else {
                    const assignment = await TeamPanelAssignment.findOne({ panel: panel._id });
                    teamCount = assignment && Array.isArray(assignment.teams) 
                        ? assignment.teams.length 
                        : 0;
                }

                return {
                    ...panel.toObject(),
                    assignedTeamsCount: teamCount // Accessible on the frontend via panel.assignedTeamsCount
                };
            })
        );

        res.json(panelsWithTeamCount);
    } catch (error) {
        console.error('Error fetching panels with assignment metrics:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Create a new panel
exports.createPanel = async (req, res) => {
    try {
        const { members, coordinator, assistantCoordinators, panelType, programme } = req.body;
        const resolvedPanelType = panelType === 'viva' ? 'viva' : 'review';
        const targetProgramme = normalizeProgramme(programme);
        console.log('Received members for createPanel:', members);
        console.log('Received coordinator for createPanel:', coordinator);
        console.log('Received assistantCoordinators for createPanel:', assistantCoordinators);
        console.log('Received panelType for createPanel:', resolvedPanelType);

        // Validate members: must have at least one member
        if (!members || members.length === 0) {
            return res.status(400).json({ message: 'Panel must have at least one member.' });
        }
        if (!coordinator) {
            return res.status(400).json({ message: 'Panel must have a coordinator.' });
        }
        // Validate for only one external member
        const memberDetails = await User.find({ '_id': { $in: members } });
        const externalMembers = memberDetails.filter(m => m.memberType === 'external');
        if (externalMembers.length > 1) {
            return res.status(400).json({ message: 'A panel can have at most one external member.' });
        }
        // Coordinator can now be in members. No longer restricted.
        // Validate that coordinator is internal faculty
        const coordinatorDetails = await User.findById(coordinator);
        if (!coordinatorDetails || coordinatorDetails.memberType === 'external') {
            return res.status(400).json({ message: 'Coordinator must be an internal faculty member.' });
        }
        // Generate panel name based on current count for this panelType and programme
        const namePrefix = resolvedPanelType === 'viva' ? `${targetProgramme} Viva Panel` : `${targetProgramme} Panel`;
        
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        const existingPanelNames = await Panel.find({ panelType: resolvedPanelType, programme: targetProgramme, ...sessionFilter }, { _id: 0, name: 1 });
        
        // Helper function to escape regex special characters in the programme name
        const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        
        // Regex to extract the number at the end, handling legacy "Panel X", "Viva Panel X", and new "Programme [Viva] Panel X"
        const panelNameRegex = new RegExp(`^(?:${escapeRegExp(targetProgramme)}\\s+)?(?:Viva\\s+)?Panel\\s+(\\d+)$`, 'i');
        
        const existingNumbers = new Set();
        if (existingPanelNames) {
            for (const p of existingPanelNames) {
                if (p.name) {
                    const match = p.name.match(panelNameRegex);
                    if (match) {
                        existingNumbers.add(parseInt(match[1], 10));
                    }
                }
            }
        }
        
        let numberTracker = 1;
        while (existingNumbers.has(numberTracker)) {
            numberTracker++;
        }
        
        const newPanelName = `${namePrefix} ${numberTracker}`;
        const newPanel = new Panel({
            name: newPanelName,
            panelType: resolvedPanelType,
            members,
            coordinator,
            assistantCoordinators: assistantCoordinators || [],
            programme: targetProgramme,
            session: req.sessionId || null
        });
        await newPanel.save();
        res.status(201).json({ message: 'Panel created successfully!', panel: newPanel });
    } catch (error) {
        console.error('Error creating panel:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Update an existing panel
exports.updatePanel = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, members, coordinator, assistantCoordinators } = req.body;
        console.log('Received members for updatePanel:', members);
        console.log('Received coordinator for updatePanel:', coordinator);
        console.log('Received assistantCoordinators for updatePanel:', assistantCoordinators);
        // if members are being updated, validate them
        if (members) {
            const memberDetails = await User.find({ '_id': { $in: members } });
            const externalMembers = memberDetails.filter(m => m.memberType === 'external');
            if (externalMembers.length > 1) {
                return res.status(400).json({ message: 'A panel can have at most one external member.' });
            }
        }
        // Coordinator can now be in members. No longer restricted.
        const panel = await Panel.findById(id);
        if (!panel) {
            return res.status(404).json({ message: 'Panel not found.' });
        }
        if (members !== undefined) {
            panel.members = members;
        }
        if (coordinator !== undefined) {
            if (coordinator) {
                const coordinatorDetails = await User.findById(coordinator);
                if (!coordinatorDetails || coordinatorDetails.memberType === 'external') {
                    return res.status(400).json({ message: 'Coordinator must be an internal faculty member.' });
                }
            }
            panel.coordinator = coordinator;
        }
        if (assistantCoordinators !== undefined) {
            panel.assistantCoordinators = assistantCoordinators;
        }
        await panel.save();

        // Keep child viva panels' coordinator / assistantCoordinators in sync with parent review panel
        if (panel.panelType === 'review' && (coordinator !== undefined || assistantCoordinators !== undefined)) {
            const vivaSync = {};
            if (coordinator !== undefined) vivaSync.coordinator = panel.coordinator;
            if (assistantCoordinators !== undefined) vivaSync.assistantCoordinators = panel.assistantCoordinators;
            await Panel.updateMany({ parentPanel: id, panelType: 'viva' }, { $set: vivaSync });
        }

        const memberIds = Array.isArray(members) ? members.map(String) : [];
        const teams = await Team.find({ panel: id });
        const filteredTeams = teams.filter((t) => {
            if (!t.guidePreference) return false;
            const guideId = t.guidePreference.toString();
            return memberIds.includes(guideId) || String(coordinator) === guideId;
        }).map((t) => t._id);
        await Team.updateMany({ _id: { $in: filteredTeams } }, { $set: { panel: null } });

        res.json({ message: 'Panel updated successfully!', panel });
    } catch (error) {
        console.error('Error updating panel:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Delete a panel
exports.deletePanel = async (req, res) => {
    try {
        const { id } = req.params;

        const panel = await Panel.findById(id);
        if (!panel) {
            return res.status(404).json({ message: 'Panel not found.' });
        }

        // Cascade delete any child viva panels under this review panel
        const childVivaPanels = await Panel.find({ parentPanel: id }).select('_id');
        if (childVivaPanels.length > 0) {
            const childVivaIds = childVivaPanels.map(p => p._id);
            await Panel.deleteMany({ _id: { $in: childVivaIds } });
        }

        await Panel.deleteOne({ _id: id });

        res.json({ message: 'Panel deleted successfully!' });
    } catch (error) {
        console.error('Error deleting panel:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get review schedules for the logged-in user (panel member or guide)
exports.getPanelReviewSchedules = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const rolesArray = Array.isArray(req.user.roles) ? req.user.roles.map(r => (typeof r === 'string' ? r : r.role)).filter(Boolean) : [];
        console.log('Review schedules - User ID:', userId, 'Role:', userRole);

        let reviewSchedules = [];

        // Prefer panel schedules if the user has panel role, even if primary token role is guide
        if (userRole === 'panel' || rolesArray.includes('panel')) {
            // For panel members, find review schedules for their panels
            console.log('User has panel role, finding review schedules for their panels');

            // Find the panel(s) the current user is a member of
            const mongoose = require('mongoose');
            const selectedPanelId = req.headers['x-selected-panel-id'];
            const panelQuery = { members: userId };
            if (req.sessionId) panelQuery.session = req.sessionId;
            if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
                panelQuery._id = selectedPanelId;
            }
            const panels = await Panel.find(panelQuery);

            if (panels.length === 0) {
                console.log('No panels found for panel member');
                return res.json([]);
            }

            const panelIds = panels.map(panel => panel._id);

            // Find TimeTables where the panel is one of the panels the user belongs to
            reviewSchedules = await TimeTable.find({
                panel: { $in: panelIds },
                status: 'scheduled',
                isNotified: true
            })
            .populate({
                path: 'panel',
                select: 'name members coordinator',
                model: 'Panel',
                populate: [
                    { path: 'members', select: 'username name memberType' },
                    { path: 'coordinator', select: 'username name' }
                ]
            })
            .populate({
                path: 'team',
                select: 'teamName teamLeader members guidePreference programme',
                populate: [
                    { path: 'teamLeader', select: 'name username' },
                    { path: 'members', select: 'name username' },
                    { path: 'guidePreference', select: 'name username' }
                ]
            });
            
            console.log('Found review schedules for panel member:', reviewSchedules.length);
            // If external member, restrict to viva only
            if (req.user.memberType === 'external') {
                // Infer slot type from available fields (slotType, type, name, description)
                const inferType = (s) => {
                    const slotType = (s.slotType || s.type || '').toString().toLowerCase();
                    const name = (s.name || '').toString().toLowerCase();
                    const desc = (s.description || '').toString().toLowerCase();
                    const text = `${name} ${desc}`;
                    if (slotType === 'viva') return 'viva';
                    if (/(viva)/.test(text)) return 'viva';
                    return null;
                };
                reviewSchedules = reviewSchedules.filter(s => {
                    const t = inferType(s);
                    return t === 'viva';
                });
            }
        } else if (userRole === 'guide' || rolesArray.includes('guide')) {
            // For guides, find review schedules for teams where they are the guide
            console.log('User is a guide, finding review schedules for their teams');
            const Team = require('../models/Team');
            const teams = await Team.find({ guidePreference: userId }).select('_id');
            const teamIds = teams.map(team => team._id);
            
            if (teamIds.length === 0) {
                console.log('No teams found for guide');
                return res.json([]);
            }

            reviewSchedules = await TimeTable.find({
                team: { $in: teamIds },
                status: 'scheduled',
                isNotified: true
            })
            .populate({
                path: 'panel',
                select: 'name members',
                model: 'Panel'
            })
            .populate({
                path: 'team',
                select: 'teamName teamLeader members programme',
                populate: [
                    { path: 'teamLeader', select: 'name username' },
                    { path: 'members', select: 'name username' }
                ]
            });
            
            console.log('Found review schedules for guide:', reviewSchedules.length);
        } else {
            console.log('User role not supported for review schedules:', userRole);
            return res.status(403).json({ message: 'Access denied for this role' });
        }

        // Compute a friendly slotLabel for each schedule to help frontend display the correct review type
        const inferLabel = (s) => {
            const slotType = (s.slotType || s.type || '').toString().toLowerCase();
            const name = (s.name || '') .toString().toLowerCase();
            const desc = (s.description || '').toString().toLowerCase();

            const findInText = (txt) => {
                if (!txt) return '';
                if (/review\s*1|review1|r1|1st review|first review/.test(txt)) return 'Review 1';
                if (/review\s*2|review2|r2|2nd review|second review/.test(txt)) return 'Review 2';
                if (/review\s*3|review3|r3|3rd review|third review/.test(txt)) return 'Review 3';
                if (/viva|viva\s*voce|viva-voce/.test(txt)) return 'Viva';
                return '';
            };

            if (slotType === 'review1') return 'Review 1';
            if (slotType === 'review2') return 'Review 2';
            if (slotType === 'review3') return 'Review 3';
            if (slotType === 'viva') return 'Viva';

            // check name and description for hints
            const fromName = findInText(name);
            if (fromName) return fromName;
            const fromDesc = findInText(desc);
            if (fromDesc) return fromDesc;

            // Fallback: if schedule.type includes viva
            if (/(viva)/.test(slotType)) return 'Viva';

            // default fallback
            return 'Review';
        };

        const outSchedules = reviewSchedules.map(s => {
            try {
                const base = s.toObject ? s.toObject() : s;
                base.slotLabel = inferLabel(base);
                return base;
            } catch (e) {
                return s;
            }
        });

        res.json(outSchedules);
    } catch (error) {
        console.error('Error fetching panel review schedules:', error);
        res.status(500).json({ message: 'Error fetching panel review schedules', error: error.message });
    }
};

// Get teams assigned to the logged-in user (panel member or guide)
exports.getAssignedTeamsForPanel = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.headers['x-selected-role'] || req.user.role;
        const selectedProgramme = req.headers['x-selected-programme'];
        console.log(userRole, selectedProgramme);
        const rolesArray = Array.isArray(req.user.roles) ? req.user.roles.map(r => (typeof r === 'string' ? r : r.role)).filter(Boolean) : [];
        console.log('User ID:', userId, 'Role:', userRole, 'Roles array:', rolesArray);

        let assignedTeams = [];

        if (userRole === 'panel' || rolesArray.includes('panel')) {
            // For panel members, find teams assigned to their panels using Team.panel for source of truth
            console.log('User is a panel member, finding teams assigned to their panels');
            const mongoose = require('mongoose');
            const selectedPanelId = req.headers['x-selected-panel-id'];
            const panelQuery = { members: userId };
            if (selectedProgramme) {
                panelQuery.programme = selectedProgramme;
            }
            if (req.sessionId) {
                panelQuery.session = req.sessionId;
            }
            if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
                panelQuery._id = selectedPanelId;
            }
            const panels = await Panel.find(panelQuery)
                .populate('members', 'username name designation email memberType')
                .populate('coordinator', 'username name');
            console.log('Found panels for user:', panels.length);

            if (panels.length === 0) {
                console.log('No panels found for user');
                return res.json([]);
            }

            const panelIds = panels.map(panel => panel._id);
            console.log('Panel IDs:', panelIds);

            const teams = await Team.find({ panel: { $in: panelIds } })
                .populate('teamLeader', 'username name')
                .populate('members', 'username name')
                .populate('guidePreference', 'username name')
                .populate({
                    path: 'panel',
                    select: 'name members coordinator',
                    populate: [
                        { path: 'members', select: 'username name designation email memberType' },
                        { path: 'coordinator', select: 'username name' }
                    ]
                })
                .populate('vivaPanel', 'name');

            const panelIdToPanel = new Map(panels.map(p => [p._id.toString(), p]));
            assignedTeams = teams.map(team => {
                const tObj = team.toObject();
                const pObj = tObj.panel || panelIdToPanel.get(tObj.panel?._id?.toString() || tObj.panel?.toString() || '');
                return {
                    ...tObj,
                    panel: pObj,
                    panelName: pObj?.name || 'Panel'
                };
            });
        } else if (userRole === 'coordinator' || rolesArray.includes('coordinator')) {
            // For coordinators, find teams assigned to their coordinated panel
            console.log('User is a coordinator, finding teams for their panel');
            const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
            const programme = normalizeProgramme(selectedProgramme);
            const panel = await getCoordinatorPanel(req, programme);
            if (!panel) {
                console.log('No panel found for coordinator');
                return res.json([]);
            }
            const teams = await Team.find({ panel: panel._id })
                .populate('teamLeader', 'username name')
                .populate('members', 'username name')
                .populate('guidePreference', 'username name')
                .populate('panel', 'name')
                .populate('vivaPanel', 'name');
            assignedTeams = teams.map(team => ({
                ...team.toObject(),
                panelName: panel.name
            }));
        } else if (userRole === 'guide' || rolesArray.includes('guide')) {
            // For guides, find teams where they are the guide
            console.log('User is a guide, finding teams where they are the guide');
            const Team = require('../models/Team');
            const teams = await Team.find({ guidePreference: userId })
                .populate('teamLeader', 'username name')
                .populate('members', 'username name')
                .populate('guidePreference', 'username name')
                .populate('panel', 'name')
                .populate('vivaPanel', 'name');
            
            assignedTeams = teams.map(team => ({
                ...team.toObject(),
                panelName: 'Guide Assignment'
            }));
            console.log('Found teams for guide:', assignedTeams.length);
        } else {
            console.log('User role not supported:', userRole);
            return res.status(403).json({ message: 'Access denied for this role' });
        }

        // Fallback: if no teams resolved but client session indicates a team context
        if (assignedTeams.length === 0 && req.user.team) {
            try {
                const team = await Team.findById(req.user.team)
                    .populate('teamLeader', 'username name')
                    .populate('members', 'username name')
                    .populate('guidePreference', 'username name')
                    .populate('panel', 'name members coordinator')
                    .populate('vivaPanel', 'name members coordinator');
                if (team) {
                    // Ensure the current user is allowed to see this team as panel member or coordinator
                    const isPanelMember = team.panel && Array.isArray(team.panel.members) && team.panel.members.some(m => m._id?.toString() === userId.toString());
                    const isCoordinator = team.panel && team.panel.coordinator && team.panel.coordinator.toString() === userId.toString();
                    if (isPanelMember || isCoordinator) {
                        assignedTeams = [{
                            ...team.toObject(),
                            panelName: team.panel?.name || 'Panel'
                        }];
                    }
                }
            } catch (e) {
                console.warn('Fallback team resolution failed:', e.message);
            }
        }

        console.log('Total assigned teams:', assignedTeams.length);
        res.json(assignedTeams);
    } catch (error) {
        console.error('Error fetching assigned teams for panel:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Debug helper to see what the server resolves for the current user
exports.debugAssignedData = async (req, res) => {
    try {
        const userId = req.user.id;
        const rolesArray = Array.isArray(req.user.roles) ? req.user.roles : [];
        const panelsAsMember = await Panel.find({ members: userId }).select('_id name');
        const panelAsCoordinator = await Panel.findOne({ coordinator: userId }).select('_id name');
        const teamByGuide = await Team.find({ guidePreference: userId }).select('_id teamName panel');
        const teamByPanels = await Team.find({ panel: { $in: panelsAsMember.map(p => p._id) } }).select('_id teamName panel');
        const teamByCoordinator = panelAsCoordinator ? await Team.find({ panel: panelAsCoordinator._id }).select('_id teamName panel') : [];
        res.json({
            user: { id: userId, role: req.user.role, roles: rolesArray },
            panelsAsMember,
            panelAsCoordinator,
            teamByGuide,
            teamByPanels,
            teamByCoordinator
        });
    } catch (e) {
        res.status(500).json({ message: 'debug failed', error: e.message });
    }
};



// Get global review period dates for public view
exports.getReviewPeriodDatesPublic = async (req, res) => {
    try {
        const selectedProgramme = req.headers['x-selected-programme'] || req.query.programme || (req.user ? req.user.programme : null);
        let cleanProg = String(selectedProgramme || 'B.E. CSE').trim();
        if (cleanProg.includes(',')) cleanProg = cleanProg.split(',')[0].trim();

        let config = await Config.findOne({ programme: cleanProg });
        if (!config) {
            config = await Config.findOne();
        }
        if (!config) {
            return res.status(404).json({ message: 'Configuration not found' });
        }
        res.json({
            startDate: config.reviewPeriodStartDate,
            endDate: config.reviewPeriodEndDate,
        });
    } catch (error) {
        console.error('Error fetching public review period dates:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Submit marks for a team (Panel)
exports.submitMarks = async (req, res) => {
    try {
        const { teamId, studentId, components, slotType } = req.body;

        // Validate slotType
        const programme = req.headers['x-selected-programme'];
        const { validSlotTypes } = await getReviewSettings(programme, req.sessionId);
        if (!slotType || !validSlotTypes.includes(slotType)) {
            return res.status(400).json({ message: `Invalid or missing slotType. Expected one of ${validSlotTypes.join(', ')}.` });
        }

        if (slotType === 'review0') {
            return res.status(400).json({ message: 'Review 0 is attendance-only. No marks can be submitted for it.' });
        }

        if (!Array.isArray(components) || components.length === 0) {
            return res.status(400).json({ message: 'components array is required and must not be empty.' });
        }

        // External examiners can only mark Viva
        if (req.user.memberType === 'external' && slotType !== 'viva') {
            return res.status(403).json({ message: 'External panel members can only mark Viva.' });
        }
        const panelMemberId = req.user.id;

        const totalMarks = components.reduce((sum, c) => sum + (Number(c.value) || 0), 0);

        const panels = await Panel.find({ members: panelMemberId });
        if (panels.length === 0) {
            return res.status(403).json({ message: 'Unauthorized: Panel member not associated with any panel.' });
        }
        const panelIds = panels.map(p => p._id);

        const team = await Team.findOne({ _id: teamId, panel: { $in: panelIds } });
        if (!team) {
            return res.status(403).json({ message: 'Unauthorized: Team not assigned to your panel.' });
        }

        // Check if student is either a team member or the team leader
        const isTeamMember = Array.isArray(team.members) && team.members.some(m => m && m.toString() === String(studentId));
        const isTeamLeader = team.teamLeader && team.teamLeader.toString() === String(studentId);
        
        if (!isTeamMember && !isTeamLeader) {
            return res.status(400).json({ message: 'Student is not a member of this team.' });
        }

        // Compute percentage from marking scheme
        const MarkingScheme = require('../models/MarkingScheme');
        const targetSession = req.sessionId || team.session;
        const sessionFilter = targetSession ? { session: targetSession } : {};
        let percentage = null;
        if (team.panel) {
            let scheme = await MarkingScheme.findOne({ panel: team.panel, slotType, evaluatorType: 'panel', ...sessionFilter });
            if (!scheme && targetSession) {
                scheme = await MarkingScheme.findOne({ panel: team.panel, slotType, evaluatorType: 'panel' });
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
                markedBy: panelMemberId, 
                slotType,
                ...(targetSession ? { session: targetSession } : {})
            },
            {
                components: components.map(c => ({ name: c.name, value: Number(c.value) })),
                totalMarks,
                percentage,
                role: 'panel',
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

// Get marks for teams assigned to the panel
exports.getMarks = async (req, res) => {
    try {
        const panelMemberId = req.user.id;
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        const panels = await Panel.find({ members: panelMemberId, ...sessionFilter });
        if (panels.length === 0) {
            return res.json({});
        }
        const panelIds = panels.map(p => p._id);

        const assignedTeams = await Team.find({ panel: { $in: panelIds }, ...sessionFilter }).select('_id');
        const teamIds = assignedTeams.map(team => team._id);

        const marks = await Mark.find({ team: { $in: teamIds }, markedBy: panelMemberId, ...sessionFilter });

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

// Coordinator: Generate slots for review scheduling
exports.generateSlotsForCoordinator = async (req, res) => {
    try {
        const { slotType, date, startTime, endTime, duration } = req.body;
        // slotType: 'review1', 'review2', etc.
        // date: 'YYYY-MM-DD', startTime/endTime: 'HH:mm' (24h)
        // duration: in minutes

        console.log('🔍 Coordinator slot generation request:', {
            coordinatorId: req.user.id,
            slotType,
            date,
            startTime,
            endTime,
            duration
        });

        // Basic validation for time window and duration
        const errors = [];
        if (!date) errors.push('Date is required.');
        if (!startTime) errors.push('Start time is required.');
        if (!endTime) errors.push('End time is required.');
        const durationNum = Number(duration);
        if (!durationNum || durationNum <= 0) errors.push('Duration must be a positive number.');
        let totalMin = 0;
        if (startTime && endTime) {
            try {
                const [sh, sm] = startTime.split(':').map(Number);
                const [eh, em] = endTime.split(':').map(Number);
                const startMin = sh * 60 + sm;
                const endMin = eh * 60 + em;
                if (endMin <= startMin) errors.push('End time must be after start time.');
                totalMin = endMin - startMin;
                if (durationNum > totalMin) errors.push('Duration cannot exceed the time window between start and end.');
            } catch (e) {
                errors.push('Invalid time format.');
            }
        }
        if (errors.length > 0) {
            return res.status(400).json({ message: 'Validation failed', errors });
        }

        // Find the coordinator's panel
        const coordinatorId = req.user.id;
        const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
        const programme = normalizeProgramme(selectedProgramme);
        const panel = await getCoordinatorPanel(req, programme);
        if (!panel) {
            console.log('❌ No panel found for coordinator:', coordinatorId, 'programme:', programme);
            return res.status(404).json({ message: `No panel found for this coordinator under programme ${programme}.` });
        }
        
        console.log('✅ Found panel for coordinator:', panel._id, panel.name);

        // Find existing schedules for this panel on the specified date (to check for conflicts)
        const dateOnly = new Date(date);
        dateOnly.setHours(0, 0, 0, 0);
        const existingSchedules = await TimeTable.find({ panel: panel._id, date: dateOnly });

        // Generate slots
        const slots = [];
        const baseDate = new Date(date);
        const [startHour, startMinute] = startTime.split(':').map(Number);
        const [endHour, endMinute] = endTime.split(':').map(Number);
        let current = new Date(baseDate);
        current.setHours(startHour, startMinute, 0, 0);
        const end = new Date(baseDate);
        end.setHours(endHour, endMinute, 0, 0);
        while (current < end) {
            const slotStart = new Date(current);
            const slotEnd = new Date(current.getTime() + duration * 60000);
            if (slotEnd > end) break;

            // Check if this slot overlaps with any existing schedule for this panel
            const conflict = existingSchedules.some(exist => {
                const existStart = new Date(exist.startTime);
                const existEnd = new Date(exist.endTime);
                return (slotStart < existEnd && slotEnd > existStart);
            });

            slots.push({
                start: slotStart,
                end: slotEnd,
                hasConflict: conflict
            });
            current = slotEnd;
        }

        // Calculate if there are extra minutes left over
        const extraMin = totalMin % durationNum;
        let extraMinutesMessage = '';
        if (extraMin > 0) {
            extraMinutesMessage = `There are extra ${extraMin} minutes left over at the end of the specified time range.`;
        }
        
        console.log('✅ Generated slots:', slots.length, '| Extra mins message:', extraMinutesMessage);
        res.json({ slots, extraMinutesMessage });
    } catch (error) {
        console.error('Error generating slots:', error);
        res.status(500).json({ message: 'Server error generating slots' });
    }
};

// Coordinator: Save generated free slots
exports.saveFreeSlotsForCoordinator = async (req, res) => {
    try {
        const { slotType, slots, date: providedDate } = req.body;
        // slots: [{ start, end }]
        const coordinatorId = req.user.id;
        const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
        const programme = normalizeProgramme(selectedProgramme);
        const panel = await getCoordinatorPanel(req, programme);
        if (!panel) {
            return res.status(404).json({ message: `No panel found for this coordinator under programme ${programme}.` });
        }

        if (!slots || !Array.isArray(slots) || slots.length === 0) {
            return res.status(400).json({ message: 'No slots provided to save.' });
        }

        // Fetch existing schedules for conflict validation
        let targetDate = null;
        if (providedDate) {
            targetDate = new Date(providedDate);
        } else if (slots[0] && slots[0].start) {
            targetDate = new Date(slots[0].start);
        }
        
        if (targetDate && !isNaN(targetDate.getTime())) {
            const dateOnly = new Date(targetDate);
            dateOnly.setHours(0, 0, 0, 0);
            const existingSchedules = await TimeTable.find({ panel: panel._id, date: dateOnly });

            for (const slot of slots) {
                const startD = new Date(slot.start);
                const endD = new Date(slot.end);
                const hasConflict = existingSchedules.some(exist => {
                    const existStart = new Date(exist.startTime);
                    const existEnd = new Date(exist.endTime);
                    return (startD < existEnd && endD > existStart);
                });
                if (hasConflict) {
                    return res.status(409).json({ message: 'Error: One or more slots overlap with already existing slots.' });
                }
            }
        }

        // Create free schedules
        for (const slot of slots) {
            let scheduleDate = null;
            if (providedDate) {
                scheduleDate = new Date(providedDate);
            } else if (slot.start) {
                scheduleDate = new Date(slot.start);
            }
            if (!scheduleDate || isNaN(scheduleDate.getTime())) {
                return res.status(400).json({ message: `Invalid or missing date.` });
            }

            // Normalize date field to midnight (date-only)
            const dateOnly = new Date(scheduleDate);
            dateOnly.setHours(0, 0, 0, 0);

            // Validate slot times
            if (!slot.start || !slot.end) {
                return res.status(400).json({ message: `Missing slot start/end times.` });
            }
            const startD = new Date(slot.start);
            const endD = new Date(slot.end);
            if (isNaN(startD.getTime()) || isNaN(endD.getTime())) {
                return res.status(400).json({ message: `Invalid slot time.` });
            }
            if (endD <= startD) {
                return res.status(400).json({ message: `End time must be after start time.` });
            }
            
            // Compose period as HH:mm-HH:mm
            const pad = (n) => String(n).padStart(2, '0');
            const period = `${pad(startD.getHours())}:${pad(startD.getMinutes())}-${pad(endD.getHours())}:${pad(endD.getMinutes())}`;

            // Create free schedule slot (team is null)
            await TimeTable.create({
                name: `${slotType} (Free)`,
                description: `${slotType} free slot created by coordinator`,
                panel: panel._id,
                team: null,
                session: req.sessionId || panel.session || null,
                date: dateOnly,
                period,
                startTime: slot.start,
                endTime: slot.end,
                duration: (endD - startD) / 60000,
                slotType,
                slotAssignedBy: coordinatorId,
                type: 'Team Review',
                status: 'scheduled',
                isNotified: true
            });
        }
        // ── Build / reset the seniority queue for this panel + slotType ──────────────────
        try {
            // 1. Collect all teams assigned to this panel (via TeamPanelAssignment or Team.panel)
            const teamPanelAssignment = await TeamPanelAssignment.findOne({
                panel: panel._id,
                ...(panel.session ? { session: panel.session } : (req.sessionId ? { session: req.sessionId } : {}))
            }) || await TeamPanelAssignment.findOne({ panel: panel._id });
            const teamIds = teamPanelAssignment ? teamPanelAssignment.teams : [];
            const teams = await Team.find({ _id: { $in: teamIds } }).select('guidePreference');

            // 2. Collect unique guides who have teams in this panel
            const guideIdSet = new Set();
            teams.forEach(t => { if (t.guidePreference) guideIdSet.add(t.guidePreference.toString()); });
            const guideIds = Array.from(guideIdSet);

            // 3. Fetch seniority for each guide
            const guides = await User.find({ _id: { $in: guideIds } }).select('_id seniority');

            // 4. Sort by seniority ascending (lower = higher priority), null seniority goes last
            guides.sort((a, b) => {
                const sa = a.seniority !== null && a.seniority !== undefined ? a.seniority : Infinity;
                const sb = b.seniority !== null && b.seniority !== undefined ? b.seniority : Infinity;
                return sa - sb;
            });

            // 5. Group guides by same seniority level
            const guideOrder = [];
            let prevSeniority = null;
            guides.forEach(g => {
                const sen = (g.seniority !== null && g.seniority !== undefined) ? g.seniority : Infinity;
                if (sen !== prevSeniority) {
                    guideOrder.push([g._id]);
                    prevSeniority = sen;
                } else {
                    guideOrder[guideOrder.length - 1].push(g._id);
                }
            });

            // 6. Upsert the queue (reset state)
            const queueDoc = await SlotAssignmentQueue.findOneAndUpdate(
                { panel: panel._id, slotType },
                {
                    $set: {
                        guideOrder,
                        currentLevel: 0,
                        confirmedAtCurrentLevel: [],
                        allConfirmedGuides: [],
                        resetAt: new Date()
                    }
                },
                { upsert: true, new: true }
            );
            console.log(`✅ SlotAssignmentQueue created/reset for panel ${panel._id} slotType=${slotType}, ${guideOrder.length} seniority levels`);

            // 7. Auto-advance if level-0 guides have no unallocated teams for this slotType
            await autoAdvanceQueue(queueDoc, panel._id, slotType);
        } catch (qErr) {
            // Queue build failure should not block the slot save response
            console.error('⚠️ Failed to rebuild SlotAssignmentQueue:', qErr.message);
        }

        res.json({ message: 'Free slots saved successfully!' });
    } catch (error) {
        console.error('Error saving free slots:', error);
        res.status(500).json({ message: 'Server error saving free slots' });
    }
};

// Helper: auto-advance the queue past levels where all guides have no unallocated teams
async function autoAdvanceQueue(queueDoc, panelId, slotType) {
    let changed = false;
    while (queueDoc.currentLevel < queueDoc.guideOrder.length) {
        const levelGuides = queueDoc.guideOrder[queueDoc.currentLevel];
        // Check if any guide at this level has at least one team with no slot assigned yet
        const levelGuideIds = levelGuides.map(id => id.toString());
        const teamsAtLevel = await Team.find({ guidePreference: { $in: levelGuideIds }, panel: panelId }).select('_id');
        const teamIdsAtLevel = teamsAtLevel.map(t => t._id.toString());
        if (teamIdsAtLevel.length === 0) {
            // No teams → auto-skip this level
            queueDoc.currentLevel += 1;
            changed = true;
            continue;
        }
        // Check if all those teams already have an assigned slot
        const unassignedSlot = await TimeTable.findOne({
            panel: panelId,
            slotType,
            team: { $in: teamsAtLevel.map(t => t._id) }
        });
        const assignedCount = await TimeTable.countDocuments({
            panel: panelId,
            slotType,
            team: { $in: teamsAtLevel.map(t => t._id) }
        });
        if (assignedCount >= teamIdsAtLevel.length) {
            queueDoc.currentLevel += 1;
            changed = true;
        } else {
            break; // There are still teams needing a slot at this level
        }
    }
    if (changed) {
        await SlotAssignmentQueue.findByIdAndUpdate(queueDoc._id, {
            $set: { currentLevel: queueDoc.currentLevel }
        });
    }
    return queueDoc;
}

// Coordinator: Assign slots to teams
exports.assignSlotsForCoordinator = async (req, res) => {
    try {
        const { slotType, assignments, date: providedDate } = req.body;
        // assignments: [{ teamId, slot: { start, end } }]
        const coordinatorId = req.user.id;
        const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
        const programme = normalizeProgramme(selectedProgramme);
        const panel = await getCoordinatorPanel(req, programme);
        if (!panel) {
            return res.status(404).json({ message: `No panel found for this coordinator under programme ${programme}.` });
        }
        
        const teamIds = assignments.map(a => a.teamId);
        const teams = await Team.find({ '_id': { $in: teamIds } }).select('_id teamName');
        const teamMap = new Map(teams.map(t => [t._id.toString(), t.teamName]));

        // No per-assignment review sequence validation: any team can be assigned any review

        // Create schedules if validation passes
        for (const assign of assignments) {
            const teamName = teamMap.get(assign.teamId) || 'Unknown Team';

            // Determine the schedule date: prefer providedDate, else derive from slot.start
            let scheduleDate = null;
            if (providedDate) {
                scheduleDate = new Date(providedDate);
            } else if (assign.slot && assign.slot.start) {
                scheduleDate = new Date(assign.slot.start);
            }
            if (!scheduleDate || isNaN(scheduleDate.getTime())) {
                return res.status(400).json({ message: `Invalid or missing date for team ${teamName}.` });
            }

            // Normalize date field to midnight (date-only) to match admin scheduling comparisons
            const dateOnly = new Date(scheduleDate);
            dateOnly.setHours(0, 0, 0, 0);

            // Validate slot times
            if (!assign.slot || !assign.slot.start || !assign.slot.end) {
                return res.status(400).json({ message: `Missing slot start/end for team ${teamName}.` });
            }
            const startD = new Date(assign.slot.start);
            const endD = new Date(assign.slot.end);
            if (!(startD instanceof Date) || isNaN(startD) || !(endD instanceof Date) || isNaN(endD)) {
                return res.status(400).json({ message: `Invalid slot time for team ${teamName}.` });
            }
            if (endD <= startD) {
                return res.status(400).json({ message: `End time must be after start time for team ${teamName}.` });
            }
            // Compose period as HH:mm-HH:mm
            const pad = (n) => String(n).padStart(2, '0');
            const period = `${pad(startD.getHours())}:${pad(startD.getMinutes())}-${pad(endD.getHours())}:${pad(endD.getMinutes())}`;

            await TimeTable.create({
                name: `${slotType} for ${teamName}`,
                description: `${slotType} scheduled by coordinator`,
                panel: panel._id,
                team: assign.teamId,
                session: req.sessionId || panel.session || null,
                date: dateOnly,
                period,
                startTime: assign.slot.start,
                endTime: assign.slot.end,
                duration: (new Date(assign.slot.end) - new Date(assign.slot.start)) / 60000,
                slotType,
                slotAssignedBy: coordinatorId,
                type: 'Team Review',
                status: 'scheduled',
                isNotified: true
            });
        }
        res.json({ message: 'Slots assigned successfully!' });
    } catch (error) {
        console.error('Error assigning slots:', error);
        res.status(500).json({ message: 'Server error assigning slots' });
    }
};

// Coordinator: Get all allotted schedules
exports.getAllottedSchedulesForCoordinator = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        // Find panels where this user is coordinator or assistant coordinator
        const selectedPanelId = req.headers['x-selected-panel-id'];
        const mongoose = require('mongoose');
        const query = {
            panelType: 'review',
            $or: [
                { coordinator: coordinatorId },
                { assistantCoordinators: coordinatorId }
            ]
        };
        if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
            query._id = selectedPanelId;
        }
        if (req.sessionId) {
            query.session = req.sessionId;
        }
        const panels = await Panel.find(query);
        const panelIds = panels.map(p => p._id);

        const scheduleFilter = { panel: { $in: panelIds } };
        if (req.sessionId) scheduleFilter.session = req.sessionId;

        let schedules = await TimeTable.find(scheduleFilter)
            .populate({
                path: 'team',
                select: 'teamName guidePreference programme',
                populate: {
                    path: 'guidePreference',
                    select: 'name'
                }
            })
            .populate({
                path: 'panel',
                select: 'name members programme',
                populate: {
                    path: 'members',
                    select: 'username name memberType'
                }
            });

        if ((!schedules || schedules.length === 0) && req.sessionId) {
            delete scheduleFilter.session;
            schedules = await TimeTable.find(scheduleFilter)
                .populate({
                    path: 'team',
                    select: 'teamName guidePreference programme',
                    populate: {
                        path: 'guidePreference',
                        select: 'name'
                    }
                })
                .populate({
                    path: 'panel',
                    select: 'name members programme',
                    populate: {
                        path: 'members',
                        select: 'username name memberType'
                    }
                });
        }

        res.json(schedules);
    } catch (error) {
        console.error('Error fetching allotted schedules for coordinator:', error);
        res.status(500).json({ message: 'Server error fetching allotted schedules' });
    }
};

// Coordinator/Admin: Delete a single allotted schedule created by the coordinator
exports.deleteAllottedSchedule = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { scheduleId } = req.params;

        const schedule = await TimeTable.findById(scheduleId).populate('panel');
        if (!schedule) {
            return res.status(404).json({ message: 'Review schedule not found.' });
        }

        // Allow deletion if requester is the coordinator of the panel the schedule belongs to, or was slotAssignedBy, or is Admin
        const isPanelCoordinator = schedule.panel && schedule.panel.coordinator && schedule.panel.coordinator.toString() === coordinatorId;
        const isCreator = schedule.slotAssignedBy && schedule.slotAssignedBy.toString() === coordinatorId;

        if (isPanelCoordinator || isCreator) {
            await TimeTable.findByIdAndDelete(scheduleId);
            return res.json({ message: 'Review schedule deleted successfully!' });
        }

        // If the requester is an admin, allow deletion regardless
        const rolesArray = Array.isArray(req.user.roles) ? req.user.roles.map(r => (typeof r === 'string' ? r : r.role)).filter(Boolean) : [];
        if (req.user.role === 'admin' || rolesArray.includes('admin')) {
            await TimeTable.findByIdAndDelete(scheduleId);
            return res.json({ message: 'Review schedule deleted successfully by admin!' });
        }

        return res.status(403).json({ message: 'Not authorized to delete this schedule.' });
    } catch (error) {
        console.error('Error deleting allotted schedule:', error);
        res.status(500).json({ message: 'Server error deleting schedule' });
    }
};

//Coordinator: Sends instructions/template to students
exports.createInstructionTemplate = async (req, res) => {
  try {
    // 1. Safety logs
    console.log("Uploaded file object context:", req.files);
    console.log("Text fields form-data payload:", req.body);

    const { reviewInstructions } = req.body;

    // 2. Hard Validation: Text instructions are explicitly required
    if (!reviewInstructions || !reviewInstructions.trim()) {
      return res.status(400).json({ 
        success: false,
        message: "Validation Error: 'reviewInstructions' text body is required." 
      });
    }

    // 3. Extract and Verify User ID from Auth Middleware payload
    const coordinatorId = req.user?._id;
    if (!coordinatorId) {
      return res.status(401).json({
        success: false,
        message: "Authentication Error: Unable to identify the submitting coordinator."
      });
    }

    // 4. NEW: Dynamically query all panel IDs assigned to this coordinator
    // .distinct('_id') returns a clean, flat array of ObjectIDs: [ObjectId('...'), ObjectId('...')]
    const selectedPanelId = req.headers['x-selected-panel-id'];
    const mongoose = require('mongoose');
    const query = { coordinator: coordinatorId, panelType: 'review' };
    if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
        query._id = selectedPanelId;
    }
    if (req.sessionId) {
        query.session = req.sessionId;
    }
    let coordinatorPanelIds = await Panel.find(query).distinct('_id');
    if (coordinatorPanelIds.length === 0 && req.sessionId) {
        delete query.session;
        coordinatorPanelIds = await Panel.find(query).distinct('_id');
    }

    // 5. Structure the payload with the gathered data strings and panel arrays
    const newTemplatePayload = {
      reviewInstructions: reviewInstructions.trim(),
      uploadedBy: coordinatorId,
      panels: coordinatorPanelIds, // Automatically binds all matching panels found in Step 4
      session: req.sessionId || null
    };

    // 6. Conditionally append file parameters if assets were uploaded
    let attachments = [];
    console.log('-------------------------------')
    console.log({files: req.files})
    if (req.files && req.files.length > 0) {
      attachments = req.files.map(file => ({
        filePath: file.path,
        fileName: file.originalname
      }));
      newTemplatePayload.filePath = req.files[0].path;
      newTemplatePayload.fileName = req.files[0].originalname;
    } else if (req.file) {
      attachments = [{
        filePath: req.file.path,
        fileName: req.file.originalname
      }];
      newTemplatePayload.filePath = req.file.path;
      newTemplatePayload.fileName = req.file.originalname;
    }
    newTemplatePayload.attachments = attachments;

    // 7. Persist records straight to MongoDB
    const templateDocument = new InstructionTemplate(newTemplatePayload);
    const savedDocument = await templateDocument.save();

    // 8. Return response context payload back to your client application
    return res.status(201).json({
      success: true,
      message: `Review guidelines dispatched successfully to your ${coordinatorPanelIds.length} assigned panels!`,
      data: savedDocument
    });

  } catch (error) {
    console.error("Critical database transaction error within createInstructionTemplate:", error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: error.message });
    }

    return res.status(500).json({ 
      success: false,
      message: "Internal Server Error: Failed to commit the instruction template records." 
    });
  }
};


// Coordinator Viva Panel controllers
exports.getCoordinatorVivaPanels = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { reviewPanelId } = req.query;
        
        if (!reviewPanelId) {
            return res.status(400).json({ message: 'reviewPanelId query parameter is required.' });
        }

        // Fetch all viva panels for this parentPanel
        const vivaPanels = await Panel.find({
            parentPanel: reviewPanelId,
            panelType: 'viva'
        })
        .populate('members', 'username name memberType email designation affiliation contactNumber seniority')
        .populate('coordinator', 'username name')
        .populate('assistantCoordinators', 'username name');

        res.json(vivaPanels);
    } catch (error) {
        console.error('Error fetching coordinator viva panels:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.saveCoordinatorVivaPanel = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { panelId, name, members, reviewPanelId } = req.body;

        if (!name || !members || !reviewPanelId) {
            return res.status(400).json({ message: 'Name, members, and reviewPanelId are required.' });
        }

        // Find the review panel to get program context and assistant coordinators
        const reviewPanel = await Panel.findById(reviewPanelId);
        if (!reviewPanel) {
            return res.status(404).json({ message: 'Parent review panel not found.' });
        }

        // Validate that the user is the coordinator/assistant of this parent review panel
        const isAuthorized = reviewPanel.coordinator.toString() === coordinatorId ||
            reviewPanel.assistantCoordinators.some(id => id.toString() === coordinatorId);

        if (!isAuthorized) {
            return res.status(403).json({ message: 'You are not authorized to create viva panels for this review panel.' });
        }

        let vivaPanel;
        if (panelId) {
            // Update existing viva panel
            vivaPanel = await Panel.findById(panelId);
            if (!vivaPanel) {
                return res.status(404).json({ message: 'Viva panel not found.' });
            }
            vivaPanel.name = name;
            vivaPanel.members = members;
        } else {
            // Create new viva panel
            vivaPanel = new Panel({
                name,
                panelType: 'viva',
                coordinator: reviewPanel.coordinator,
                assistantCoordinators: reviewPanel.assistantCoordinators,
                members,
                programme: reviewPanel.programme,
                parentPanel: reviewPanelId,
                session: reviewPanel.session || req.sessionId || null
            });
        }

        await vivaPanel.save();
        res.json({ message: 'Viva panel saved successfully!', vivaPanel });
    } catch (error) {
        console.error('Error saving coordinator viva panel:', error);
        if (error.code === 11000) {
            return res.status(400).json({ message: 'A viva panel with this name already exists in this programme.' });
        }
        res.status(500).json({ message: 'Server error' });
    }
};

exports.deleteCoordinatorVivaPanel = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { id } = req.params;

        const vivaPanel = await Panel.findById(id);
        if (!vivaPanel) {
            return res.status(404).json({ message: 'Viva panel not found.' });
        }

        // Verify ownership/coordinator authorization
        if (vivaPanel.coordinator.toString() !== coordinatorId &&
            !vivaPanel.assistantCoordinators.some(cid => cid.toString() === coordinatorId)) {
            return res.status(403).json({ message: 'You are not authorized to delete this viva panel.' });
        }

        // Delete the panel
        await Panel.deleteOne({ _id: id });

        // Unset vivaPanel from any team referencing it
        const Team = require('../models/Team');
        await Team.updateMany({ vivaPanel: id }, { $set: { vivaPanel: null } });

        res.json({ message: 'Viva panel deleted successfully!' });
    } catch (error) {
        console.error('Error deleting coordinator viva panel:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getCoordinatorVivaTeams = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { reviewPanelId } = req.query;

        if (!reviewPanelId) {
            return res.status(400).json({ message: 'reviewPanelId query parameter is required.' });
        }

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        const Team = require('../models/Team');
        const teams = await Team.find({ panel: reviewPanelId, ...sessionFilter })
            .populate('teamLeader', 'username name')
            .populate('members', 'username name')
            .populate('vivaPanel', 'name');

        res.json(teams);
    } catch (error) {
        console.error('Error fetching coordinator viva teams:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.assignVivaPanelToTeam = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { teamId, vivaPanelId } = req.body;

        if (!teamId) {
            return res.status(400).json({ message: 'teamId is required.' });
        }

        const Team = require('../models/Team');
        const team = await Team.findById(teamId);
        if (!team) {
            return res.status(404).json({ message: 'Team not found.' });
        }

        // Verify coordinator is authorized for this team (must be the team's review panel coordinator/assistant)
        const parentReviewPanel = await Panel.findById(team.panel);
        if (!parentReviewPanel) {
            return res.status(400).json({ message: 'Team does not belong to any review panel.' });
        }

        const isAuthorized = parentReviewPanel.coordinator.toString() === coordinatorId ||
            parentReviewPanel.assistantCoordinators.some(id => id.toString() === coordinatorId);

        if (!isAuthorized) {
            return res.status(403).json({ message: 'You do not coordinate this team\'s review panel.' });
        }

        // If assigning a viva panel, check that it exists and belongs to the same parent review panel
        if (vivaPanelId) {
            const vivaPanel = await Panel.findById(vivaPanelId);
            if (!vivaPanel) {
                return res.status(404).json({ message: 'Viva panel not found.' });
            }
            if (vivaPanel.parentPanel.toString() !== team.panel.toString()) {
                return res.status(400).json({ message: 'Selected Viva panel does not belong to this team\'s review panel.' });
            }
            team.vivaPanel = vivaPanelId;
        } else {
            team.vivaPanel = null;
        }

        await team.save();
        res.json({ message: 'Viva panel assigned successfully!', team });
    } catch (error) {
        console.error('Error assigning viva panel to team:', error);
        res.status(500).json({ message: 'Server error' });
    }
};


// Get all teams coordinated by the logged-in coordinator 
exports.getCoordinatedTeams = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        
        // 1. Get the raw value from headers or user object
        let rawProgramme = req.headers['x-selected-programme'] || req.user.programme;
        rawProgramme = normalizeProgramme(rawProgramme);
        
        // 2. If it's a comma-separated string like "UG, UG", clean it up into an array of clean values
        let programmeArray = [];
        if (typeof rawProgramme === 'string') {
            programmeArray = rawProgramme.split(',').map(p => p.trim());
        } else if (Array.isArray(rawProgramme)) {
            programmeArray = rawProgramme.map(p => p.toString().trim());
        } else {
            programmeArray = [rawProgramme.toString().trim()];
        }

        // Remove any duplicates (turns ["UG", "UG"] into ["UG"])
        programmeArray = [...new Set(programmeArray)];

        // 3. Build a regex array for case-insensitive matching
        const regexFilters = programmeArray.map(prog => new RegExp(`^${prog}$`, 'i'));

        // 4. Find all panels matching the coordinator and the programme
        const selectedPanelId = req.headers['x-selected-panel-id'];
        const mongoose = require('mongoose');
        let panels = [];

        const basePanelQuery = {
            panelType: 'review',
            $or: [
                { coordinator: coordinatorId },
                { assistantCoordinators: coordinatorId }
            ]
        };

        if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
            const specificQuery = { ...basePanelQuery, _id: selectedPanelId };
            if (req.sessionId) specificQuery.session = req.sessionId;
            panels = await Panel.find(specificQuery)
                .populate('coordinator', 'username name')
                .populate('members', 'username name designation email memberType');
            if (panels.length === 0) {
                panels = await Panel.find({ ...basePanelQuery, _id: selectedPanelId })
                    .populate('coordinator', 'username name')
                    .populate('members', 'username name designation email memberType');
            }
        }

        if (panels.length === 0) {
            const progQuery = { ...basePanelQuery, programme: { $in: regexFilters } };
            if (req.sessionId) progQuery.session = req.sessionId;
            panels = await Panel.find(progQuery)
                .populate('coordinator', 'username name')
                .populate('members', 'username name designation email memberType');
            if (panels.length === 0) {
                panels = await Panel.find({ ...basePanelQuery, programme: { $in: regexFilters } })
                    .populate('coordinator', 'username name')
                    .populate('members', 'username name designation email memberType');
            }
        }

        if (!panels || panels.length === 0) {
            return res.status(404).json({ 
                message: `No panel found where you are assigned as a coordinator for programme matching "${rawProgramme}".` 
            });
        }

        // 5. Find all teams assigned to any of these panels
        const panelIds = panels.map(p => p._id);
        const teamFilter = { panel: { $in: panelIds } };
        if (req.sessionId) teamFilter.session = req.sessionId;

        let coordinatedTeams = await Team.find(teamFilter)
            .populate('teamLeader', 'username name')
            .populate('members', 'username name')
            .populate('guidePreference', 'username name')
            .populate({
                path: 'panel',
                select: 'name members coordinator',
                populate: [
                    { path: 'members', select: 'username name designation email memberType' },
                    { path: 'coordinator', select: 'username name' }
                ]
            })
            .populate({
                path: 'vivaPanel',
                select: 'name members coordinator',
                populate: [
                    { path: 'members', select: 'username name designation email memberType' },
                    { path: 'coordinator', select: 'username name' }
                ]
            });

        if ((!coordinatedTeams || coordinatedTeams.length === 0) && req.sessionId) {
            coordinatedTeams = await Team.find({ panel: { $in: panelIds } })
                .populate('teamLeader', 'username name')
                .populate('members', 'username name')
                .populate('guidePreference', 'username name')
                .populate({
                    path: 'panel',
                    select: 'name members coordinator',
                    populate: [
                        { path: 'members', select: 'username name designation email memberType' },
                        { path: 'coordinator', select: 'username name' }
                    ]
                })
                .populate({
                    path: 'vivaPanel',
                    select: 'name members coordinator',
                    populate: [
                        { path: 'members', select: 'username name designation email memberType' },
                        { path: 'coordinator', select: 'username name' }
                    ]
                });
        }

        // 6. Inject the panel context for frontend convenience
        const formattedTeams = coordinatedTeams.map(team => {
            const tObj = team.toObject();
            const matchedPanel = panels.find(p => p._id.toString() === (tObj.panel?._id || tObj.panel)?.toString());
            const panelName = tObj.panel?.name || matchedPanel?.name || '';
            const panelObj = tObj.panel || matchedPanel || null;
            return {
                ...tObj,
                panel: panelObj,
                panelName: panelName
            };
        });

        console.log(`Found ${formattedTeams.length} coordinated teams across ${panels.length} panel(s)`);
        res.json(formattedTeams);

    } catch (error) {
        console.error('Error fetching coordinated teams:', error);
        res.status(500).json({ message: 'Server error while fetching coordinated teams', error: error.message });
    }
};

// Coordinator: Get panel stats (total teams, free slots, occupied slots) for a given slotType
exports.getPanelStats = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const { slotType } = req.query;
        const selectedProgramme = req.headers['x-selected-programme'] || req.user.programme;
        const programme = normalizeProgramme(selectedProgramme);

        // Find the coordinator's panel
        let panel = await getCoordinatorPanel(req, programme);
        if (!panel) {
            return res.json({ totalTeams: 0, freeSlots: 0, occupiedSlots: 0, requiredSlots: 0 });
        }

        // Total teams assigned to this panel
        const totalTeams = await Team.countDocuments({ panel: panel._id });

        // Build the slot query
        const slotQuery = { panel: panel._id };
        if (slotType) slotQuery.slotType = slotType;

        // Free slots: team is null
        const freeSlots = await TimeTable.countDocuments({ ...slotQuery, team: null });

        // Occupied slots: team is set
        const occupiedSlots = await TimeTable.countDocuments({ ...slotQuery, team: { $ne: null } });

        const totalSlots = freeSlots + occupiedSlots;
        const requiredSlots = Math.max(0, totalTeams - totalSlots);

        res.json({ totalTeams, freeSlots, occupiedSlots, totalSlots, requiredSlots });
    } catch (error) {
        console.error('Error fetching panel stats:', error);
        res.status(500).json({ message: 'Server error fetching panel stats' });
    }
};

exports.assignTeamToSlot = async (req, res) => {
    try {
        const { scheduleId, teamId } = req.body;
        const coordinatorId = req.user.id;

        if (!scheduleId || !teamId) {
            return res.status(400).json({ message: 'Schedule ID and Team ID are required.' });
        }

        const isReadOnly = req.user.role === 'assistant coordinator';
        if (isReadOnly) {
            return res.status(403).json({ message: 'Action forbidden in Read-Only Mode.' });
        }

        // Find the timetable slot
        const slot = await TimeTable.findById(scheduleId);
        if (!slot) {
            return res.status(404).json({ message: 'Slot not found.' });
        }

        // Verify the slot is assigned to a panel coordinated by this user
        const panel = await Panel.findOne({
            _id: slot.panel,
            $or: [
                { coordinator: coordinatorId },
                { assistantCoordinators: coordinatorId }
            ]
        });
        if (!panel) {
            return res.status(403).json({ message: 'Access denied. You do not coordinate this panel.' });
        }

        if (slot.team) {
            return res.status(400).json({ message: 'Slot is already occupied.' });
        }

        // Verify the team exists and belongs to this panel
        const team = await Team.findOne({ _id: teamId, panel: panel._id });
        if (!team) {
            return res.status(404).json({ message: 'Team not found or does not belong to this panel.' });
        }

        // Verify the team is not already assigned to any slot for this slotType
        const alreadyAssigned = await TimeTable.findOne({
            panel: panel._id,
            slotType: slot.slotType,
            team: teamId
        });
        if (alreadyAssigned) {
            return res.status(400).json({ message: `Team is already assigned to a slot for ${slot.slotType}.` });
        }

        // Assign team to slot
        slot.team = team._id;
        slot.name = `${slot.slotType} for ${team.teamName}`;
        slot.description = `${slot.slotType} scheduled by coordinator`;
        slot.slotAssignedBy = coordinatorId;
        await slot.save();

        res.json({ message: 'Team assigned to slot successfully!', slot });
    } catch (error) {
        console.error('Error assigning team to slot:', error);
        res.status(500).json({ message: 'Server error assigning team to slot' });
    }
};

exports.unassignTeamFromSlot = async (req, res) => {
    try {
        const { scheduleId } = req.body;
        const coordinatorId = req.user.id;

        if (!scheduleId) {
            return res.status(400).json({ message: 'Schedule ID is required.' });
        }

        const isReadOnly = req.user.role === 'assistant coordinator';
        if (isReadOnly) {
            return res.status(403).json({ message: 'Action forbidden in Read-Only Mode.' });
        }

        // Find the timetable slot
        const slot = await TimeTable.findById(scheduleId);
        if (!slot) {
            return res.status(404).json({ message: 'Slot not found.' });
        }

        // Verify the slot is assigned to a panel coordinated by this user
        const panel = await Panel.findOne({
            _id: slot.panel,
            $or: [
                { coordinator: coordinatorId },
                { assistantCoordinators: coordinatorId }
            ]
        });
        if (!panel) {
            return res.status(403).json({ message: 'Access denied. You do not coordinate this panel.' });
        }

        if (!slot.team) {
            return res.status(400).json({ message: 'Slot is already free.' });
        }

        // Unassign team
        slot.team = null;
        slot.name = `${slot.slotType} (Free)`;
        slot.description = `${slot.slotType} free slot created by coordinator`;
        slot.slotAssignedBy = coordinatorId;
        await slot.save();

        res.json({ message: 'Team unassigned from slot successfully!', slot });
    } catch (error) {
        console.error('Error unassigning team from slot:', error);
        res.status(500).json({ message: 'Server error unassigning team from slot' });
    }
};

exports.getCoordinatorInstructionTemplates = async (req, res) => {
    try {
        const coordinatorId = req.user.id;
        const selectedPanelId = req.headers['x-selected-panel-id'];
        const mongoose = require('mongoose');

        let query = { uploadedBy: coordinatorId };

        if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
            query.panels = selectedPanelId;
        }
        if (req.sessionId) {
            query.session = req.sessionId;
        }

        let templates = await InstructionTemplate.find(query)
            .populate('uploadedBy', 'name')
            .select('reviewInstructions filePath fileName attachments uploadedBy createdAt session')
            .sort({ createdAt: -1 });

        if ((!templates || templates.length === 0) && req.sessionId) {
            delete query.session;
            templates = await InstructionTemplate.find(query)
                .populate('uploadedBy', 'name')
                .select('reviewInstructions filePath fileName attachments uploadedBy createdAt session')
                .sort({ createdAt: -1 });
        }

        res.json({ success: true, data: templates });
    } catch (error) {
        console.error('Error fetching coordinator instruction templates:', error);
        res.status(500).json({ message: 'Server error fetching announcements' });
    }
};

exports.getPanelInstructions = async (req, res) => {
    try {
        const { panelId } = req.params;
        const mongoose = require('mongoose');

        if (!panelId || !mongoose.Types.ObjectId.isValid(panelId)) {
            return res.status(400).json({ message: 'Invalid or missing panel ID.' });
        }

        const templateFilter = { panels: panelId };
        if (req.sessionId) templateFilter.session = req.sessionId;

        let templates = await InstructionTemplate.find(templateFilter)
            .populate('uploadedBy', 'name')
            .select('reviewInstructions filePath fileName attachments uploadedBy createdAt session')
            .sort({ createdAt: -1 });

        if ((!templates || templates.length === 0) && req.sessionId) {
            templates = await InstructionTemplate.find({ panels: panelId })
                .populate('uploadedBy', 'name')
                .select('reviewInstructions filePath fileName attachments uploadedBy createdAt session')
                .sort({ createdAt: -1 });
        }

        let myTeams = [];
        if (req.user && req.user.role === 'guide') {
            const Team = require('../models/Team');
            const teamQuery = {
                guidePreference: req.user.id,
                $or: [{ panel: panelId }, { vivaPanel: panelId }]
            };
            if (req.sessionId) teamQuery.session = req.sessionId;
            myTeams = await Team.find(teamQuery)
                .populate('teamLeader', 'name')
                .populate('members', 'name')
                .select('teamName teamLeader members');

            if ((!myTeams || myTeams.length === 0) && req.sessionId) {
                delete teamQuery.session;
                myTeams = await Team.find(teamQuery)
                    .populate('teamLeader', 'name')
                    .populate('members', 'name')
                    .select('teamName teamLeader members');
            }
        }

        res.json({ success: true, data: templates, myTeams });
    } catch (error) {
        console.error('Error fetching panel instructions:', error);
        res.status(500).json({ message: 'Server error fetching instructions' });
    }
};

// Coordinator: Get total attendance hours for current session and programme
exports.getCoordinatorAttendanceHours = async (req, res) => {
    try {
        const Config = require('../models/Config');
        const { getReviewSettings, resolveStageHours } = require('../utils/reviewSettings');
        const rawProgramme = req.headers['x-selected-programme'] || req.query.programme || req.user.programme || 'B.E. CSE';
        let programme = String(rawProgramme).trim();
        if (programme.includes(',')) programme = programme.split(',')[0].trim();
        if (programme.toLowerCase() === 'ug' || programme === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            programme = 'B.E. CSE';
        }

        const { numReviews, vivaRequired, review0Required, validSlotTypes } = await getReviewSettings(programme, req.sessionId);

        const configQuery = { programme };
        if (req.sessionId) configQuery.session = req.sessionId;

        let config = await Config.findOne(configQuery);
        if (!config && req.sessionId) {
            config = await Config.findOne({ programme });
        }

        const { stageHours, totalHours } = resolveStageHours(
            config?.reviewAttendanceHours,
            validSlotTypes,
            config ? (config.totalAttendanceHours || 0) : 0
        );

        res.json({
            success: true,
            programme,
            sessionId: req.sessionId || null,
            numReviews,
            vivaRequired,
            review0Required,
            validSlotTypes,
            reviewAttendanceHours: stageHours,
            totalAttendanceHours: totalHours
        });
    } catch (error) {
        console.error('Error fetching coordinator attendance hours:', error);
        res.status(500).json({ message: 'Server error fetching attendance hours' });
    }
};

// Coordinator: Save/upload per-review attendance hours for current session and programme
exports.saveCoordinatorAttendanceHours = async (req, res) => {
    try {
        const Config = require('../models/Config');
        const Attendance = require('../models/Attendance');
        const Team = require('../models/Team');
        const { getReviewSettings, toPlainHoursMap, resolveStageHours } = require('../utils/reviewSettings');

        const { totalAttendanceHours, reviewAttendanceHours } = req.body;
        const rawProgramme = req.body.programme || req.headers['x-selected-programme'] || req.query.programme || req.user.programme || 'B.E. CSE';
        let programme = String(rawProgramme).trim();
        if (programme.includes(',')) programme = programme.split(',')[0].trim();
        if (programme.toLowerCase() === 'ug' || programme === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            programme = 'B.E. CSE';
        }

        const { validSlotTypes } = await getReviewSettings(programme, req.sessionId);

        const configFilter = { programme };
        if (req.sessionId) configFilter.session = req.sessionId;

        let config = await Config.findOne(configFilter);

        let parsedHours = 0;
        let updatedStageMap = toPlainHoursMap(config?.reviewAttendanceHours);

        if (reviewAttendanceHours && typeof reviewAttendanceHours === 'object' && !Array.isArray(reviewAttendanceHours)) {
            for (const slot of validSlotTypes) {
                const rawVal = reviewAttendanceHours[slot];
                const num = rawVal === '' || rawVal === undefined || rawVal === null ? 0 : Number(rawVal);
                if (isNaN(num) || num < 0) {
                    return res.status(400).json({ message: `Attendance hours for ${slot} must be a valid non-negative number.` });
                }
                updatedStageMap[slot] = num;
                parsedHours += num;
            }
        } else {
            parsedHours = Number(totalAttendanceHours);
            if (isNaN(parsedHours) || parsedHours < 0) {
                return res.status(400).json({ message: 'Total attendance hours must be a valid positive number.' });
            }
        }

        if (!config) {
            config = new Config({
                programme,
                session: req.sessionId || null,
                totalAttendanceHours: parsedHours,
                reviewAttendanceHours: updatedStageMap
            });
        } else {
            config.totalAttendanceHours = parsedHours;
            config.reviewAttendanceHours = updatedStageMap;
            config.markModified('reviewAttendanceHours');
        }
        await config.save();

        // Update all existing Attendance records for teams in this programme and session
        try {
            const teamQuery = { programme };
            if (req.sessionId) teamQuery.session = req.sessionId;
            const teams = await Team.find(teamQuery).select('_id');
            const teamIds = teams.map(t => t._id);

            if (teamIds.length > 0) {
                const attQuery = { team: { $in: teamIds } };
                if (req.sessionId) attQuery.session = req.sessionId;
                const attendanceRecords = await Attendance.find(attQuery);

                for (const att of attendanceRecords) {
                    att.totalHours = parsedHours;
                    if (Array.isArray(att.studentAttendances)) {
                        att.studentAttendances.forEach(sa => {
                            const { totalHours: studentAttended } = resolveStageHours(
                                sa.reviewHours,
                                validSlotTypes,
                                sa.attendedHours || 0
                            );
                            sa.attendedHours = studentAttended;
                            if (parsedHours > 0) {
                                sa.attendancePercentage = Math.min(100, Number(((studentAttended / parsedHours) * 100).toFixed(2)));
                            } else {
                                sa.attendancePercentage = 0;
                            }
                        });
                    }
                    await att.save();
                }
            }
        } catch (syncErr) {
            console.warn('Warning syncing attendance percentage updates:', syncErr.message);
        }

        const { stageHours } = resolveStageHours(updatedStageMap, validSlotTypes, parsedHours);

        res.json({
            success: true,
            message: `Attendance hours for ${programme} updated (Total: ${parsedHours} hours).`,
            totalAttendanceHours: parsedHours,
            reviewAttendanceHours: stageHours,
            validSlotTypes,
            programme
        });
    } catch (error) {
        console.error('Error saving coordinator attendance hours:', error);
        res.status(500).json({ message: 'Server error saving attendance hours' });
    }
};

// Coordinator: Get overall project attendance summary across all teams in programme and session
exports.getCoordinatorProjectAttendanceSummary = async (req, res) => {
    try {
        const Config = require('../models/Config');
        const Attendance = require('../models/Attendance');
        const Team = require('../models/Team');
        const { getReviewSettings, resolveStageHours } = require('../utils/reviewSettings');

        const rawProgramme = req.headers['x-selected-programme'] || req.query.programme || req.user.programme || 'B.E. CSE';
        let programme = String(rawProgramme).trim();
        if (programme.includes(',')) programme = programme.split(',')[0].trim();
        if (programme.toLowerCase() === 'ug' || programme === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            programme = 'B.E. CSE';
        }

        const { numReviews, vivaRequired, review0Required, validSlotTypes } = await getReviewSettings(programme, req.sessionId);

        const configQuery = { programme };
        if (req.sessionId) configQuery.session = req.sessionId;
        let config = await Config.findOne(configQuery);
        if (!config && req.sessionId) {
            config = await Config.findOne({ programme });
        }
        const { stageHours: reviewAttendanceHours, totalHours: totalAttendanceHours } = resolveStageHours(
            config?.reviewAttendanceHours,
            validSlotTypes,
            config ? (config.totalAttendanceHours || 0) : 0
        );

        const teamQuery = { status: 'approved' };
        if (programme) teamQuery.programme = programme;
        if (req.sessionId) teamQuery.session = req.sessionId;

        const teams = await Team.find(teamQuery)
            .populate('teamLeader', 'username name')
            .populate('members', 'username name')
            .populate('guidePreference', 'username name')
            .populate('panel', 'name')
            .sort({ teamName: 1 });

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

        const buildStudentSummary = (userObj, att, isLeader) => {
            const sa = att?.studentAttendances?.find(s => s.student.toString() === userObj._id.toString());
            const { stageHours: reviewHours, totalHours: attendedHours } = resolveStageHours(
                sa?.reviewHours,
                validSlotTypes,
                sa ? (sa.attendedHours || 0) : 0
            );
            const percentage = totalAttendanceHours > 0
                ? Math.min(100, Number(((attendedHours / totalAttendanceHours) * 100).toFixed(2)))
                : (sa?.attendancePercentage || 0);
            return {
                studentId: userObj._id,
                username: userObj.username,
                name: userObj.name,
                isLeader,
                reviewHours,
                attendedHours,
                totalHours: totalAttendanceHours,
                attendancePercentage: percentage
            };
        };

        const summary = teams.map(team => {
            const att = attMap[team._id.toString()];
            const allStudents = [];

            if (team.teamLeader) {
                allStudents.push(buildStudentSummary(team.teamLeader, att, true));
            }

            if (Array.isArray(team.members)) {
                team.members.forEach(m => {
                    allStudents.push(buildStudentSummary(m, att, false));
                });
            }

            return {
                teamId: team._id,
                teamName: team.teamName,
                programme: team.programme,
                guide: team.guidePreference ? { id: team.guidePreference._id, name: team.guidePreference.name, username: team.guidePreference.username } : null,
                panel: team.panel ? { id: team.panel._id, name: team.panel.name } : null,
                totalAttendanceHours,
                reviewAttendanceHours,
                students: allStudents,
                lastUpdated: att?.lastUpdated || null
            };
        });

        res.json({
            success: true,
            programme,
            numReviews,
            vivaRequired,
            review0Required,
            validSlotTypes,
            reviewAttendanceHours,
            totalAttendanceHours,
            teams: summary
        });
    } catch (error) {
        console.error('Error fetching coordinator project attendance summary:', error);
        res.status(500).json({ message: 'Server error fetching project attendance summary' });
    }
};
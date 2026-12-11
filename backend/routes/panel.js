const express = require('express');
const router = express.Router();
const panelController = require('../controllers/panelController');
const auth = require('../middleware/auth');
const { templateUpload } = require('../middleware/upload');
const authorize = require('../middleware/authorize');
const attendanceController = require('../controllers/attendanceController');
const attendanceExportController = require('../controllers/attendanceExportController');

// Admin-only routes for panel management
router.get('/', auth, authorize(['admin']), panelController.getAllPanels);
router.post('/', auth, authorize(['admin']), panelController.createPanel);
router.put('/:id', auth, authorize(['admin']), panelController.updatePanel);
router.delete('/:id', auth, authorize(['admin']), panelController.deletePanel);

// Panel member routes (allow panel, guide, coordinator, and admin)
router.get('/assigned-teams', auth, authorize(['panel', 'guide', 'coordinator', 'admin']), panelController.getAssignedTeamsForPanel);

// Debug assigned data for a user (panels and teams resolution)
router.get('/debug-assigned', auth, authorize(['panel', 'guide', 'coordinator', 'admin']), panelController.debugAssignedData);

// Temporary route for testing - bypasses database issues
router.get('/assigned-teams-test', (req, res) => {
    console.log('Test route called - no auth required');
    res.json({ message: 'Test route working - database connection issue bypassed', teams: [] });
});

// Debug route to check token details
router.get('/debug-token', (req, res) => {
    console.log('🔍 Debug token route called');
    console.log('🔍 Headers:', req.headers);
    console.log('🔍 Authorization header:', req.headers.authorization);
    
    if (req.headers.authorization) {
        const token = req.headers.authorization.replace('Bearer ', '');
        console.log('🔍 Token length:', token.length);
        console.log('🔍 Token preview:', token.substring(0, 50) + '...');
        
        try {
            const jwt = require('jsonwebtoken');
            const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-here-change-in-production';
            const decoded = jwt.verify(token, JWT_SECRET);
            console.log('🔍 Decoded token:', decoded);
            
            res.json({ 
                message: 'Token debug info',
                tokenLength: token.length,
                tokenPreview: token.substring(0, 50) + '...',
                decoded: decoded,
                isValid: true
            });
        } catch (error) {
            console.error('❌ Token verification failed:', error.message);
            res.json({ 
                message: 'Token verification failed',
                error: error.message,
                isValid: false
            });
        }
    } else {
        res.json({ message: 'No authorization header provided' });
    }
});

// Review schedules for panel members (allow panel, guide, and admin)
router.get('/review-schedules', auth, authorize(['panel', 'guide', 'admin']), panelController.getPanelReviewSchedules);



// New route for fetching public review period dates
router.get('/review-period-dates', auth, panelController.getReviewPeriodDatesPublic);

// New route for submitting marks (allow panel, guide, and admin)
router.post('/marks', auth, authorize(['panel', 'guide', 'admin']), panelController.submitMarks);

// New route for getting marks (allow panel, guide, and admin)
router.get('/marks', auth, authorize(['panel', 'guide', 'admin']), panelController.getMarks);

// Coordinator scheduling routes (allow both coordinator and admin)
router.post('/coordinator/generate-slots', auth, authorize(['coordinator', 'admin']), panelController.generateSlotsForCoordinator);
router.post('/coordinator/save-free-slots', auth, authorize(['coordinator', 'admin']), panelController.saveFreeSlotsForCoordinator);
router.post('/coordinator/assign-slots', auth, authorize(['coordinator', 'admin']), panelController.assignSlotsForCoordinator);
router.get('/coordinator/allotted-schedules', auth, authorize(['coordinator', 'assistant coordinator', 'admin']), panelController.getAllottedSchedulesForCoordinator);
// Allow coordinator (or admin) to delete an allotted schedule they created
router.delete('/coordinator/allotted-schedules/:scheduleId', auth, authorize(['coordinator', 'admin']), panelController.deleteAllottedSchedule);
router.post('/coordinator/assign-slot-team', auth, authorize(['coordinator', 'admin']), panelController.assignTeamToSlot);
router.post('/coordinator/unassign-slot-team', auth, authorize(['coordinator', 'admin']), panelController.unassignTeamFromSlot);
router.get('/coordinator/instruction-templates', auth, authorize(['coordinator', 'assistant coordinator', 'admin']), panelController.getCoordinatorInstructionTemplates);
router.get('/panel/:panelId/instructions', auth, authorize(['guide', 'panel', 'coordinator', 'assistant coordinator', 'admin']), panelController.getPanelInstructions);

// Coordinator panel stats (teams assigned, free/occupied slots)
router.get('/coordinator/panel-stats', auth, authorize(['coordinator', 'assistant coordinator', 'admin']), panelController.getPanelStats);

// Coordinator Attendance Hours endpoints
router.get('/coordinator/attendance-hours', auth, authorize(['coordinator', 'assistant coordinator', 'admin']), panelController.getCoordinatorAttendanceHours);
router.post('/coordinator/attendance-hours', auth, authorize(['coordinator', 'admin']), panelController.saveCoordinatorAttendanceHours);
router.get('/coordinator/project-attendance-summary', auth, authorize(['coordinator', 'assistant coordinator', 'admin']), panelController.getCoordinatorProjectAttendanceSummary);

// Coordinator Viva Panel endpoints
router.get('/coordinator/viva-panels', auth, authorize(['coordinator', 'assistant coordinator']), panelController.getCoordinatorVivaPanels);
router.post('/coordinator/viva-panel', auth, authorize(['coordinator']), panelController.saveCoordinatorVivaPanel);
router.delete('/coordinator/viva-panel/:id', auth, authorize(['coordinator']), panelController.deleteCoordinatorVivaPanel);
router.get('/coordinator/viva-teams', auth, authorize(['coordinator', 'assistant coordinator']), panelController.getCoordinatorVivaTeams);
router.post('/coordinator/assign-viva-panel', auth, authorize(['coordinator']), panelController.assignVivaPanelToTeam);

// Panel member status (returns all panels where user is a member in programme & session)
router.get('/member/panel-status', auth, authorize(['panel', 'guide', 'coordinator', 'assistant coordinator', 'admin']), async (req, res) => {
    try {
        const userId = req.user.id;
        let userProgramme = req.headers['x-selected-programme'] || 'B.E. CSE';
        if (typeof userProgramme === 'string') {
            userProgramme = userProgramme.split(',')[0].trim();
        }
        if (userProgramme.toLowerCase() === 'ug' || userProgramme === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            userProgramme = 'B.E. CSE';
        }

        const Panel = require('../models/Panel');
        const query = {
            members: userId,
            programme: userProgramme
        };
        if (req.sessionId) {
            query.session = req.sessionId;
        }

        const panels = await Panel.find(query)
            .populate('members', 'username name')
            .populate('coordinator', 'username name');

        res.json({
            hasPanel: panels.length > 0,
            panels,
            programme: userProgramme
        });
    } catch (error) {
        console.error('Error checking panel member status:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Debug route for coordinators to check their panel assignment
router.get('/coordinator/panel-status', auth, authorize(['coordinator', 'assistant coordinator', 'admin']), async (req, res) => {
    console.log("entered-----------")
    try {
        const coordinatorId = req.user.id;
        
        // 1. Extract the program context from the headers (default to 'UG' if missing)
        let userProgramme = req.headers['x-selected-programme'] || 'UG';
        if (typeof userProgramme === 'string') {
            userProgramme = userProgramme.split(',')[0].trim();
        }
        if (userProgramme.toLowerCase() === 'ug' || userProgramme === 'B.E COMPUTER SCIENCE AND ENGINEERING') {
            userProgramme = 'B.E. CSE';
        }
        console.log({reqhead: req.headers, userProgramme})
        // console.log(req.headers['x-selected-programme'] , 'UG')
        const Panel = require('../models/Panel');
        const Team = require('../models/Team');
        
        const panels = await Panel.find({ 
                    programme: userProgramme, // Assumes your Panel model maps a 'programme' string field
                    panelType: 'review', // Ensure we only get parent review panels
                    $or: [
                        { coordinator: coordinatorId },
                        { assistantCoordinators: coordinatorId }
                    ]
                })
                .populate('members', 'username name')
                .populate('coordinator', 'username name');
        
        if (!panels || panels.length === 0) {
            return res.json({
                hasPanel: false,
                message: `No panels assigned to this coordinator for the ${userProgramme} program context`,
                coordinatorId: coordinatorId,
                programme: userProgramme
            });
        }
        
        const selectedPanelId = req.headers['x-selected-panel-id'];
        let activePanel = panels[0];
        if (selectedPanelId) {
            const found = panels.find(p => p._id.toString() === selectedPanelId.toString());
            if (found) activePanel = found;
        }

        // 3. Find only teams belonging to this active panel
        const teams = await Team.find({ panel: activePanel._id })
            .populate('teamLeader', 'username name')
            .populate('members', 'username name')
            .populate('guidePreference', 'username name');
        
        res.json({
            hasPanel: true,
            panel: activePanel,
            panels: panels,
            teams: teams,
            coordinatorId: coordinatorId,
            programme: userProgramme
        });
    } catch (error) {
        console.error('Error checking coordinator panel status:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Debug route to check coordinator authorization
router.get('/coordinator/debug-auth', auth, (req, res) => {
    res.json({
        message: 'Authorization successful',
        user: {
            id: req.user.id,
            username: req.user.username,
            role: req.user.role,
            roles: req.user.roles
        }
    });
});

// Debug: see resolved panels and teams for current user
router.get('/debug-assigned', auth, authorize(['panel','guide','coordinator','admin']), panelController.debugAssignedData);

// New route for checking attendance
router.post('/attendance/check', auth, attendanceController.checkAttendanceForTeams);

// New route for checking schedule existence
router.post('/check-schedule-exists', auth, attendanceController.checkPreviousScheduleExists);

router.get('/coordinator/coordinated-teams', auth, authorize(['coordinator', 'assistant coordinator']), panelController.getCoordinatedTeams);

router.get('/coordinator/export-zeroth-attendance', auth, authorize(['coordinator', 'assistant coordinator']), attendanceExportController.exportZerothReviewAttendance);
router.get('/coordinator/download-attendance', auth, authorize(['coordinator', 'assistant coordinator']), attendanceExportController.downloadPanelAttendance);
router.get('/coordinator/download-marks', auth, authorize(['coordinator', 'assistant coordinator']), attendanceExportController.downloadPanelMarks);

router.post('/coordinator/instruction-template',auth,authorize(['coordinator']),templateUpload,panelController.createInstructionTemplate)
module.exports = router; 
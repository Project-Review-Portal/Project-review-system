const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const MaterialComponent = require('../models/MaterialComponent');
const MaterialSetting = require('../models/MaterialSetting');
const FinalReport = require('../models/FinalReport');
const Panel = require('../models/Panel');
const Team = require('../models/Team');
const TeamPanelAssignment = require('../models/TeamPanelAssignment')
// ---------------------------------------------------------------------------
// Helper — build a case-insensitive regex for programme matching
// ---------------------------------------------------------------------------
function programmeRegex(programme) {
    const escaped = programme.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
    return new RegExp(`^${escaped}$`, 'i');
}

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

// Helper — build coordinator scope query matching programme, session, and active panel
const buildCoordinatorScopeQuery = async (req, userId, programme) => {
    const panelId = req.query.panelId || req.headers['x-selected-panel-id'];
    const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
    const query = {
        programme: programmeRegex(programme),
        ...sessionFilter
    };

    if (panelId && mongoose.Types.ObjectId.isValid(panelId)) {
        const panelDoc = await Panel.findOne({
            _id: panelId,
            $or: [{ coordinator: userId }, { assistantCoordinators: userId }]
        });
        if (panelDoc) {
            query.panel = panelDoc._id;
        } else {
            query.createdBy = userId;
            query.panel = panelId;
        }
    } else {
        query.createdBy = userId;
    }
    return query;
};

// Helper — resolve panelId when coordinator creates a component or requirement
const resolveCoordinatorPanelId = async (req, userId, programme, explicitPanelId) => {
    const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
    const headerPanelId = req.headers['x-selected-panel-id'];
    let resolvedPanelId = explicitPanelId || (headerPanelId && mongoose.Types.ObjectId.isValid(headerPanelId) ? headerPanelId : null);

    if (!resolvedPanelId) {
        const panel = await Panel.findOne({
            $or: [{ coordinator: userId }, { assistantCoordinators: userId }],
            panelType: { $ne: 'viva' },
            programme: programmeRegex(programme),
            ...sessionFilter
        });
        resolvedPanelId = panel ? panel._id : null;
    }
    return resolvedPanelId;
};

// ---------------------------------------------------------------------------
// GET /api/materials/components
// Coordinator only — returns components created for their current programme/panel
// ---------------------------------------------------------------------------
exports.getMaterialComponents = async (req, res) => {
    try {
        const userId = req.user.id;
        const rawProgramme = req.headers['programme'] || req.headers['x-selected-programme'] || req.user.programme || 'UG';
        const programme = normalizeProgramme(rawProgramme);
        const query = await buildCoordinatorScopeQuery(req, userId, programme);

        const components = await MaterialComponent.find(query)
            .populate('panel', 'name')
            .sort({ createdAt: 1 });
        res.json(components);
    } catch (error) {
        console.error('Error fetching material components:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// POST /api/materials/components
// Coordinator only — create a new material component
// ---------------------------------------------------------------------------
exports.createMaterialComponent = async (req, res) => {
    try {
        const { name, panelId } = req.body;
        if (!name || !String(name).trim()) {
            return res.status(400).json({ message: 'Component name is required.' });
        }
        const userId = req.user.id;
        const rawProgramme = req.headers['programme'] || req.headers['x-selected-programme'] || req.user.programme;
        const programme = normalizeProgramme(rawProgramme);
        const resolvedPanelId = await resolveCoordinatorPanelId(req, userId, programme, panelId);

        const component = new MaterialComponent({
            panel: resolvedPanelId,
            programme,
            name: String(name).trim(),
            createdBy: userId,
            session: req.sessionId || null
        });

        await component.save();
        await component.populate('panel', 'name');
        res.status(201).json(component);
    } catch (error) {
        console.error('Error creating material component:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// PUT /api/materials/components/:id
// Coordinator only — update component name
// ---------------------------------------------------------------------------
exports.updateMaterialComponent = async (req, res) => {
    try {
        const { name } = req.body;
        const { id } = req.params;
        if (!name || !String(name).trim()) {
            return res.status(400).json({ message: 'Component name is required.' });
        }

        const component = await MaterialComponent.findById(id);
        if (!component) {
            return res.status(404).json({ message: 'Component not found.' });
        }
        if (component.createdBy.toString() !== req.user.id.toString()) {
            return res.status(403).json({ message: 'Not authorized to update this component.' });
        }

        component.name = String(name).trim();
        await component.save();
        await component.populate('panel', 'name');
        res.json(component);
    } catch (error) {
        console.error('Error updating material component:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// DELETE /api/materials/components/:id
// Coordinator only — delete component and cascade delete its requirements & uploads
// ---------------------------------------------------------------------------
exports.deleteMaterialComponent = async (req, res) => {
    try {
        const { id } = req.params;
        const component = await MaterialComponent.findById(id);
        if (!component) {
            return res.status(404).json({ message: 'Component not found.' });
        }
        if (component.createdBy.toString() !== req.user.id.toString()) {
            return res.status(403).json({ message: 'Not authorized to delete this component.' });
        }

        const childSettings = await MaterialSetting.find({ component: id }).select('_id');
        const childIds = childSettings.map(s => s._id);

        if (childIds.length > 0) {
            await FinalReport.deleteMany({ materialSetting: { $in: childIds } });
            await MaterialSetting.deleteMany({ _id: { $in: childIds } });
        }
        await component.deleteOne();

        res.json({ message: 'Component and its requirements deleted successfully.' });
    } catch (error) {
        console.error('Error deleting material component:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// GET /api/materials/settings
// Coordinator only — returns settings they created for their current programme
// Optional query param: ?panelId=<id> to filter by specific panel
// ---------------------------------------------------------------------------
exports.getMaterialSettings = async (req, res) => {
    try {
        const userId = req.user.id;
        const rawProgramme = req.headers['programme'] || req.headers['x-selected-programme'] || req.user.programme || 'UG';
        const programme = normalizeProgramme(rawProgramme);
        const query = await buildCoordinatorScopeQuery(req, userId, programme);

        const settings = await MaterialSetting.find(query)
            .populate('panel', 'name')
            .populate('component', '_id name');
        res.json(settings);
    } catch (error) {
        console.error('Error fetching material settings:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// POST /api/materials/settings
// Coordinator only — create a new material requirement setting
// Body: { name, fileType: string[], isRequired, panelId?, componentId? }
// ---------------------------------------------------------------------------
exports.createMaterialSetting = async (req, res) => {
    try {
        const { name, fileType, isRequired, panelId, componentId, component } = req.body;
        const userId = req.user.id;
        const rawProgramme = req.headers['programme'] || req.headers['x-selected-programme'] || req.user.programme;
        const programme = normalizeProgramme(rawProgramme);

        // Normalise fileType — always store as an array of lowercase strings
        const normalisedFileType = Array.isArray(fileType)
            ? fileType.map(t => t.trim().toLowerCase()).filter(Boolean)
            : typeof fileType === 'string'
                ? fileType.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
                : [];

        const resolvedPanelId = await resolveCoordinatorPanelId(req, userId, programme, panelId);
        const resolvedComponentId = componentId || component || null;

        const setting = new MaterialSetting({
            panel: resolvedPanelId,
            component: resolvedComponentId && mongoose.Types.ObjectId.isValid(resolvedComponentId) ? resolvedComponentId : null,
            programme,
            name,
            fileType: normalisedFileType,
            isRequired,
            createdBy: userId,
            session: req.sessionId || null
        });

        await setting.save();
        await setting.populate('panel', 'name');
        await setting.populate('component', '_id name');
        res.status(201).json(setting);
    } catch (error) {
        console.error('Error creating material setting:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// PUT /api/materials/settings/:id
// Coordinator only — update their own setting
// ---------------------------------------------------------------------------
exports.updateMaterialSetting = async (req, res) => {
    try {
        const { name, fileType, isRequired, componentId, component } = req.body;
        const { id } = req.params;

        const setting = await MaterialSetting.findById(id);
        if (!setting) {
            return res.status(404).json({ message: 'Setting not found.' });
        }

        if (setting.createdBy.toString() !== req.user.id.toString()) {
            return res.status(403).json({ message: 'Not authorized to update this setting.' });
        }

        // Normalise fileType to array
        const normalisedFileType = Array.isArray(fileType)
            ? fileType.map(t => t.trim().toLowerCase()).filter(Boolean)
            : typeof fileType === 'string'
                ? fileType.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
                : setting.fileType;

        setting.name = name;
        setting.fileType = normalisedFileType;
        setting.isRequired = isRequired;
        if (componentId !== undefined || component !== undefined) {
            const nextComp = componentId || component;
            setting.component = nextComp && mongoose.Types.ObjectId.isValid(nextComp) ? nextComp : null;
        }

        await setting.save();
        await setting.populate('panel', 'name');
        await setting.populate('component', '_id name');
        res.json(setting);
    } catch (error) {
        console.error('Error updating material setting:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// DELETE /api/materials/settings/:id
// Coordinator only — delete setting and cascade remove uploads
// ---------------------------------------------------------------------------
exports.deleteMaterialSetting = async (req, res) => {
    try {
        const { id } = req.params;
        const setting = await MaterialSetting.findById(id);

        if (!setting) {
            return res.status(404).json({ message: 'Setting not found.' });
        }

        if (setting.createdBy.toString() !== req.user.id.toString()) {
            return res.status(403).json({ message: 'Not authorized to delete this setting.' });
        }

        await setting.deleteOne();
        await FinalReport.deleteMany({ materialSetting: id });

        res.json({ message: 'Setting deleted successfully.' });
    } catch (error) {
        console.error('Error deleting material setting:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// GET /api/materials/student/requirements
// Student only — returns settings & uploads scoped to their team's coordinator
// Only shows settings for the student's specific panel
// ---------------------------------------------------------------------------
exports.getStudentRequirements = async (req, res) => {
    try {
        const userId = req.user.id;

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        // Find the student's team (they may be teamLeader or a regular member)
        const team = await Team.findOne({
            $or: [
                { members: userId },
                { teamLeader: userId }
            ],
            ...sessionFilter
        }).populate('panel');

        if (!team) {
            return res.status(404).json({ message: 'Team not found. Please join or form a team first.' });
        }

        let settings = [];
        let components = [];
        const progFilter = programmeRegex(normalizeProgramme(team.programme || 'UG'));

        if (team.panel && team.panel.coordinator) {
            // Strict path: find components & settings specifically for this team's panel
            const strictQuery = {
                createdBy: team.panel.coordinator,
                panel: team.panel._id,
                programme: progFilter,
                ...sessionFilter
            };
            components = await MaterialComponent.find(strictQuery).sort({ createdAt: 1 });
            settings = await MaterialSetting.find(strictQuery).populate('component', '_id name');

            // Fallback: only include legacy coordinator settings/components that have no specific panel assigned (panel: null)
            if (settings.length === 0 && components.length === 0) {
                const legacyQuery = {
                    createdBy: team.panel.coordinator,
                    $or: [{ panel: null }, { panel: { $exists: false } }],
                    programme: progFilter,
                    ...sessionFilter
                };
                components = await MaterialComponent.find(legacyQuery).sort({ createdAt: 1 });
                settings = await MaterialSetting.find(legacyQuery).populate('component', '_id name');
            }
        } else {
            // No panel assigned yet — try to find settings without a specific panel for programme only
            const fallbackQuery = {
                $or: [{ panel: null }, { panel: { $exists: false } }],
                programme: progFilter,
                ...sessionFilter
            };
            components = await MaterialComponent.find(fallbackQuery).sort({ createdAt: 1 });
            settings = await MaterialSetting.find(fallbackQuery).populate('component', '_id name');
        }

        // Populate materialSetting so frontend can compare by _id safely
        const uploads = await FinalReport.find({ team: team._id, ...sessionFilter })
            .populate('materialSetting', '_id name fileType isRequired component');

        console.log(`[getStudentRequirements] team=${team._id} components=${components.length} settings=${settings.length} uploads=${uploads.length}`);
        res.json({ components, settings, uploads });
    } catch (error) {
        console.error('Error fetching student requirements:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// POST /api/materials/student/upload/:settingId
// Student only — upload a material file for a specific setting (saves as draft)
// ---------------------------------------------------------------------------
exports.uploadMaterial = async (req, res) => {
    try {
        const { settingId } = req.params;
        const userId = req.user.id;

        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded.' });
        }

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        // Resolve the student's team
        const team = await Team.findOne({
            $or: [
                { members: userId },
                { teamLeader: userId }
            ],
            ...sessionFilter
        });

        if (!team) {
            return res.status(404).json({ message: 'Team not found.' });
        }

        if (!team.isLocked) {
            return res.status(400).json({ message: 'Your team must be locked before uploading materials.' });
        }

        const setting = await MaterialSetting.findById(settingId);
        if (!setting) {
            return res.status(404).json({ message: 'Material setting not found.' });
        }

        // ── File type validation ──────────────────────────────────────────
        // setting.fileType is now an array of lowercase extensions
        const allowedTypes = Array.isArray(setting.fileType)
            ? setting.fileType.map(t => t.trim().toLowerCase().replace(/^\./, ''))
            : [];

        const uploadedExt = path.extname(req.file.originalname)
            .toLowerCase()
            .replace(/^\./, '');

        if (allowedTypes.length > 0 && !allowedTypes.includes('any') && !allowedTypes.includes(uploadedExt)) {
            // Remove the already-saved file to avoid orphaned uploads
            try { fs.unlinkSync(req.file.path); } catch (_) {}
            return res.status(400).json({
                message: `Invalid file type. Expected: ${allowedTypes.join(', ')}. Got: ${uploadedExt || 'unknown'}.`
            });
        }
        // ─────────────────────────────────────────────────────────────────

        // Check if an upload already exists for this team+setting
        let upload = await FinalReport.findOne({ team: team._id, materialSetting: settingId, ...sessionFilter });

        if (upload) {
            if (upload.status === 'approved') {
                try { fs.unlinkSync(req.file.path); } catch (_) {}
                return res.status(400).json({ message: 'Cannot replace an approved material.' });
            }
            // Replace the existing upload — reset to draft
            upload.filePath = req.file.path.replace(/\\/g, '/');
            upload.fileName = req.file.originalname;
            upload.uploadedBy = userId;
            upload.status = 'draft';
            upload.remarks = '';
            await upload.save();
        } else {
            upload = new FinalReport({
                team: team._id,
                materialSetting: settingId,
                filePath: req.file.path.replace(/\\/g, '/'),
                fileName: req.file.originalname,
                uploadedBy: userId,
                status: 'draft',
                session: req.sessionId || team.session || null
            });
            await upload.save();
        }

        // Return upload with materialSetting populated for immediate frontend use
        await upload.populate('materialSetting', '_id name fileType isRequired');
        res.status(201).json({ message: 'File saved as draft successfully.', upload });
    } catch (error) {
        console.error('Error uploading material:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// PUT /api/materials/student/submit
// Student only — promotes all draft uploads for their team to 'uploaded'
// This makes them visible to the coordinator/guide for review
// ---------------------------------------------------------------------------
exports.submitMaterials = async (req, res) => {
    try {
        const userId = req.user.id;

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        // 1. Resolve the student's team
        const team = await Team.findOne({
            $or: [
                { members: userId },
                { teamLeader: userId }
            ],
            ...sessionFilter
        }).populate('panel');

        if (!team) {
            return res.status(404).json({ message: 'Team not found.' });
        }

        if (!team.isLocked) {
            return res.status(400).json({ message: 'Your team must be locked before submitting materials.' });
        }

        // 2. Fetch the material settings expected for this team
        let settings = [];
        if (team.panel && team.panel.coordinator) {
            settings = await MaterialSetting.find({
                createdBy: team.panel.coordinator,
                panel: team.panel._id,
                programme: programmeRegex(normalizeProgramme(team.programme || 'UG')),
                ...sessionFilter
            });
            if (settings.length === 0) {
                settings = await MaterialSetting.find({
                    createdBy: team.panel.coordinator,
                    $or: [{ panel: null }, { panel: { $exists: false } }],
                    programme: programmeRegex(normalizeProgramme(team.programme || 'UG')),
                    ...sessionFilter
                });
            }
        } else {
            settings = await MaterialSetting.find({
                $or: [{ panel: null }, { panel: { $exists: false } }],
                programme: programmeRegex(normalizeProgramme(team.programme || 'UG')),
                ...sessionFilter
            });
        }

        // 3. Fetch existing uploads for this team
        const uploads = await FinalReport.find({ team: team._id, ...sessionFilter });

        // 4. Map settings that have a VALID upload (we explicitly ignore 'rejected', 'guide_rejected', and 'coordinator_rejected' ones)
        const validUploadedSettingIds = uploads
            .filter(u => u.status !== 'rejected' && u.status !== 'guide_rejected' && u.status !== 'coordinator_rejected')
            .map(u => (u.materialSetting ? u.materialSetting.toString() : null))
            .filter(Boolean);

        // 5. Verify if any required file is missing or remains uncorrected/rejected
        const missingRequiredSettings = settings.filter(setting => 
            setting.isRequired && !validUploadedSettingIds.includes(setting._id.toString())
        );

        if (missingRequiredSettings.length > 0) {
            const missingNames = missingRequiredSettings.map(s => s.name).join(', ');
            return res.status(400).json({ 
                message: `Cannot submit. The following required material(s) must be re-uploaded or are missing: ${missingNames}` 
            });
        }

        // 6. Promote all drafts to 'pending_guide' (starts Student -> Guide -> Coordinator workflow)
        const result = await FinalReport.updateMany(
            { team: team._id, status: 'draft' },
            { $set: { status: 'pending_guide' } }
        );

        // Fetch fresh list to return back to UI state
        const updatedUploads = await FinalReport.find({ team: team._id })
            .populate('materialSetting', '_id name fileType isRequired');

        res.json({
            message: `${result.modifiedCount} file(s) submitted successfully for guide review.`,
            uploads: updatedUploads
        });
    } catch (error) {
        console.error('Error submitting materials:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// GET /api/materials/review/teams
// Coordinator & Guide — returns teams, settings, and uploads scoped to their role
// Filters out 'draft' uploads — coordinator/guide only see uploaded/approved/rejected
// ---------------------------------------------------------------------------
exports.getTeamsMaterials = async (req, res) => {
    try {
        const userId = req.user?._id || req.user?.id;
        const role = (req.headers['role'] || req.headers['x-selected-role'] || (req.user && req.user.role) || '').toLowerCase();
        const rawProgramme = req.headers['programme'] || req.headers['x-selected-programme'] || req.user?.programme || 'UG';
        const targetProgramme = normalizeProgramme(rawProgramme);
        const progRegex = programmeRegex(targetProgramme);
        const selectedPanelId = req.query.panelId || req.headers['x-selected-panel-id'];

        let teams = [];
        let settings = [];
        let targetPanelIds = [];

        console.log("Resolved Role:", role, "Active Panel ID:", selectedPanelId);

        if (!userId) {
            return res.status(401).json({ message: 'Unauthorized: No User ID found' });
        }

        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

        // ── 1. Resolve Panels & Teams based on role ─────────────────────────
        if (role === 'coordinator' || role === 'assistant coordinator') {
            // Coordinator: Find panels they manage within the target programme in current session
            const allPanels = await Panel.find({
                $or: [{ coordinator: userId }, { assistantCoordinators: userId }],
                panelType: { $ne: 'viva' },
                programme: progRegex,
                ...sessionFilter
            });

            let activePanels = allPanels;
            if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
                const matched = allPanels.filter(p => p._id.toString() === selectedPanelId.toString());
                if (matched.length > 0) {
                    activePanels = matched;
                }
            } else if (allPanels.length > 1) {
                // Default to the first panel (matches sidebar Active Panel default)
                activePanels = [allPanels[0]];
            }

            if (activePanels.length > 0) {
                targetPanelIds = activePanels.map(p => p._id);

                // Resolve teams assigned to the active panel(s) via Team.panel or TeamPanelAssignment
                const assignments = await TeamPanelAssignment.find({ panel: { $in: targetPanelIds }, ...sessionFilter });
                const assignedTeamIds = assignments.flatMap(a => a.teams);

                teams = await Team.find({
                    $or: [
                        { panel: { $in: targetPanelIds } },
                        { _id: { $in: assignedTeamIds }, panel: null }
                    ],
                    programme: progRegex,
                    ...sessionFilter
                }).populate('panel', 'name coordinator');
            }

            // Settings: Get settings specifically assigned to active panel(s) OR legacy settings without a panel
            settings = await MaterialSetting.find({
                programme: progRegex,
                ...sessionFilter,
                $or: [
                    { panel: { $in: targetPanelIds } },
                    { panel: null, createdBy: userId }
                ]
            }).populate('panel', 'name').populate('component', '_id name');

        } else if (role === 'guide') {
            // Guide: Find teams where this user is the approved guide in current session
            teams = await Team.find({
                guidePreference: userId,
                status: 'approved',
                programme: progRegex,
                ...sessionFilter
            }).populate('panel', 'name coordinator');

            if (teams.length > 0) {
                const teamIds = teams.map(t => t._id);

                // Find panels assigned to these guide's teams via TeamPanelAssignment
                const assignments = await TeamPanelAssignment.find({ teams: { $in: teamIds }, ...sessionFilter });
                targetPanelIds = assignments.map(a => a.panel);

                // Also collect direct panel IDs from populated team documents if available
                teams.forEach(t => {
                    if (t.panel && !targetPanelIds.some(pid => pid.toString() === t.panel._id.toString())) {
                        targetPanelIds.push(t.panel._id);
                    }
                });

                // Settings: Fetch settings belonging to the guide's panels, or fall back to program defaults
                settings = await MaterialSetting.find({
                    programme: progRegex,
                    ...sessionFilter,
                    $or: [
                        { panel: { $in: targetPanelIds } },
                        { panel: null } 
                    ]
                }).populate('panel', 'name').populate('component', '_id name');
            }
        }

        if (!teams || teams.length === 0) {
            return res.json({ settings, uploads: [], teams: [] });
        }

        // ── 2. Fetch uploads for these teams — EXCLUDING drafts ────────────
        const teamIds = teams.map(t => t._id);
        const uploads = await FinalReport.find({
            team: { $in: teamIds },
            status: { $ne: 'draft' },
            ...sessionFilter
        })
            .populate('team', 'teamName _id programme')
            .populate('materialSetting', '_id name fileType isRequired');

        return res.json({ settings, uploads, teams });
    } catch (error) {
        console.error('Error fetching teams materials:', error);
        return res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// PUT /api/materials/review/:uploadId/status
// Coordinator & Guide — approve or reject a student's upload
// ---------------------------------------------------------------------------
exports.updateUploadStatus = async (req, res) => {
    try {
        const { uploadId } = req.params;
        const { status, remarks } = req.body;
        const userId = req.user.id;
        const role = (req.headers['role'] || req.headers['x-selected-role'] || (req.user && req.user.role) || '').toLowerCase();

        console.log(`[updateUploadStatus] Received request -> uploadId: ${uploadId}, requestedAction: ${status}, role: "${role}", userId: ${userId}`);

        if (!['approved', 'rejected'].includes(status)) {
            console.warn(`[updateUploadStatus] Rejected invalid status: "${status}"`);
            return res.status(400).json({ message: 'Invalid status. Must be "approved" or "rejected".' });
        }

        const upload = await FinalReport.findById(uploadId);
        if (!upload) {
            console.warn(`[updateUploadStatus] Upload not found: ${uploadId}`);
            return res.status(404).json({ message: 'Upload not found.' });
        }

        console.log(`[updateUploadStatus] Existing upload state -> status: "${upload.status}", team: ${upload.team}`);

        if (role === 'guide') {
            if (status === 'approved') {
                upload.status = 'pending_coordinator';
                upload.guideApprovedBy = userId;
                upload.guideApprovedAt = new Date();
                upload.remarks = '';
            } else if (status === 'rejected') {
                upload.status = 'guide_rejected';
                upload.remarks = remarks || '';
                upload.rejectedByRole = 'guide';
                upload.rejectedAt = new Date();
                upload.rejections.push({
                    fileName: upload.fileName,
                    filePath: upload.filePath,
                    remarks: remarks || ''
                });
            }
        } else {
            // Coordinator or Assistant Coordinator
            // Enforce that guide must approve first!
            if (upload.status !== 'pending_coordinator') {
                console.warn(`[updateUploadStatus] Coordinator attempt blocked: Upload status is "${upload.status}", expected "pending_coordinator"`);
                return res.status(400).json({ message: `Cannot review upload: Current status is "${upload.status}". Guide approval is required first.` });
            }

            if (status === 'approved') {
                upload.status = 'approved';
                upload.approvedBy = userId;
                upload.coordinatorApprovedBy = userId;
                upload.coordinatorApprovedAt = new Date();
                upload.remarks = '';
            } else if (status === 'rejected') {
                upload.status = 'coordinator_rejected';
                upload.remarks = remarks || '';
                upload.rejectedByRole = 'coordinator';
                upload.rejectedAt = new Date();
                upload.rejections.push({
                    fileName: upload.fileName,
                    filePath: upload.filePath,
                    remarks: remarks || ''
                });
            }
        }

        await upload.save();
        console.log(`[updateUploadStatus] Successfully updated upload ${uploadId} -> new status: "${upload.status}"`);

        // Return with materialSetting populated
        await upload.populate('materialSetting', '_id name fileType isRequired');
        await upload.populate('team', 'teamName _id programme');
        res.json(upload);
    } catch (error) {
        console.error('[updateUploadStatus] Server Error:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// ---------------------------------------------------------------------------
// GET /api/materials/download/:uploadId
// Coordinator, Guide, Student — download a file
// ---------------------------------------------------------------------------
exports.downloadMaterial = async (req, res) => {
    try {
        const { uploadId } = req.params;
        const upload = await FinalReport.findById(uploadId);
        if (!upload) {
            return res.status(404).json({ message: 'File not found.' });
        }

        const filePath = path.resolve(upload.filePath);

        if (fs.existsSync(filePath)) {
            res.download(filePath, upload.fileName);
        } else {
            res.status(404).json({ message: 'File no longer exists on server.' });
        }
    } catch (error) {
        console.error('Error downloading material:', error);
        res.status(500).json({ message: 'Server Error' });
    }
};
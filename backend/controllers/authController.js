const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Team = require('../models/Team');
const Panel = require('../models/Panel');
const nodemailer = require('nodemailer');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-here-change-in-production';

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '465', 10),
    secure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465' || true,
    auth: {
        user: process.env.SMTP_USER || 'cseceg24@gmail.com',
        pass: process.env.SMTP_PASS || 'gvuvoumzoufcimcp',
    },
});

// Function to get user's active roles based on team assignments and optional session
const getUserActiveRoles = async (userId, sessionId = null) => {
    const activeRoles = [];
    
    try {
        const Programme = require('../models/Programme');
        const sessionQuery = sessionId ? {
            $or: [
                { session: sessionId },
                { session: null },
                { session: { $exists: false } }
            ]
        } : {};

        const allProgrammes = await Programme.find(sessionQuery).sort({ name: 1 });
        const programmeNames = allProgrammes.map(p => p.name);
        // Only fallback to 'B.E. CSE' if no session is specified and no programmes exist in database
        if (!sessionId && programmeNames.length === 0) {
            programmeNames.unshift('B.E. CSE');
        }

        // 1. Guide role: Every faculty member can defaultly be a guide for all programs
        for (const progName of programmeNames) {
            activeRoles.push({ role: 'guide', team: null, programme: progName });
        }

        // 2. Panel role: Check if user is a member of any panel/team dynamically
        const userPanels = await Panel.find({ members: userId, ...sessionQuery }).select('_id programme');
        const panelProgrammes = new Set();
        for (const p of userPanels) {
            if (p.programme) panelProgrammes.add(p.programme);
        }

        if (userPanels.length > 0) {
            const panelIds = userPanels.map(p => p._id);
            const teamsWithPanels = await Team.find({ panel: { $in: panelIds }, ...sessionQuery }).select('_id programme');
            for (const t of teamsWithPanels) {
                if (t.programme) panelProgrammes.add(t.programme);
            }
        }
        for (const prog of panelProgrammes) {
            activeRoles.push({ role: 'panel', team: null, programme: prog });
        }

        // 3. Coordinator role: Check if user is coordinator dynamically via Review Panel or directly on Team
        const coordinatorPanels = await Panel.find({ coordinator: userId, panelType: 'review', ...sessionQuery }).select('_id programme');
        const coordinatorProgrammes = new Set();
        for (const p of coordinatorPanels) {
            if (p.programme) coordinatorProgrammes.add(p.programme);
        }

        if (coordinatorPanels.length > 0) {
            const panelIds = coordinatorPanels.map(p => p._id);
            const teamsWithPanel = await Team.find({ panel: { $in: panelIds }, ...sessionQuery }).select('_id programme');
            for (const t of teamsWithPanel) {
                if (t.programme) coordinatorProgrammes.add(t.programme);
            }
        }

        const coordinatorTeams = await Team.find({ coordinator: userId, ...sessionQuery }).select('_id programme');
        for (const t of coordinatorTeams) {
            if (t.programme) coordinatorProgrammes.add(t.programme);
        }

        for (const prog of coordinatorProgrammes) {
            activeRoles.push({ role: 'coordinator', team: null, programme: prog });
        }

        // 4. Assistant Coordinator role: Check if user is assistant coordinator dynamically via Review Panel
        const asstCoordinatorPanels = await Panel.find({ assistantCoordinators: userId, panelType: 'review', ...sessionQuery }).select('_id programme');
        const asstCoordinatorProgrammes = new Set();
        for (const p of asstCoordinatorPanels) {
            if (p.programme) asstCoordinatorProgrammes.add(p.programme);
        }

        if (asstCoordinatorPanels.length > 0) {
            const panelIds = asstCoordinatorPanels.map(p => p._id);
            const teamsWithPanel = await Team.find({ panel: { $in: panelIds }, ...sessionQuery }).select('_id programme');
            for (const t of teamsWithPanel) {
                if (t.programme) asstCoordinatorProgrammes.add(t.programme);
            }
        }
        for (const prog of asstCoordinatorProgrammes) {
            activeRoles.push({ role: 'assistant coordinator', team: null, programme: prog });
        }

        return activeRoles;
    } catch (error) {
        console.error('Error getting user active roles:', error);
        // Fallback to user's potential roles if there's an error
        const user = await User.findById(userId);
        return user?.roles || [];
    }
};

exports.getUserRoles = async (req, res) => {
    try {
        const userId = req.user.id;
        const sessionId = req.sessionId || req.query.sessionId || null;
        const activeRoles = await getUserActiveRoles(userId, sessionId);
        res.json({ roles: activeRoles });
    } catch (error) {
        console.error('Error fetching user roles:', error);
        res.status(500).json({ message: 'Error fetching roles' });
    }
};

// Authenticated: Reset password after first login
exports.resetPassword = async (req, res) => {
    try {
        const { oldPassword, newPassword, confirmPassword } = req.body;
        if (!oldPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({ message: 'All fields are required' });
        }
        if (newPassword !== confirmPassword) {
            return res.status(400).json({ message: 'New password and confirmation do not match' });
        }

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Verify current password
        const isMatch = await bcrypt.compare(oldPassword, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Current password is incorrect' });
        }

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(newPassword, salt);
        user.mustChangePassword = false;
        await user.save();

        return res.json({ message: 'Password updated successfully' });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ message: 'Server error during password reset' });
    }
};
exports.login = async (req, res) => {
    try {
        const { username, password } = req.body; // 'username' can be an email now
        console.log('Login attempt:', { username }); // Debug log

        // Find user by username or email
        const user = await User.findOne({ $or: [ { username }, { email: username } ] });
        console.log('User found:', user ? 'Yes' : 'No'); // Debug log
        
        if (!user) {
            console.log('Login failed: User not found'); // Debug log
            return res.status(401).json({ 
                message: 'Invalid credentials' 
            });
        }

        // Check password
        const isMatch = await bcrypt.compare(password, user.password);
        console.log('Password match:', isMatch ? 'Yes' : 'No'); // Debug log
        
        if (!isMatch) {
            console.log('Login failed: Invalid password'); // Debug log
            return res.status(401).json({ 
                message: 'Invalid credentials' 
            });
        }

        // Get the first role for the user (primary role)
        const firstRole = user.roles[0];
        if (!firstRole) {
            return res.status(403).json({ message: 'User has no assigned roles.' });
        }

        // For faculty users, include all faculty roles with team mapping (null if none)
        let activeRoles = [];
        if (['guide', 'panel', 'coordinator', 'assistant coordinator'].includes(firstRole.role)) {
            activeRoles = await getUserActiveRoles(user._id, req.sessionId);
        } else {
            // For non-faculty users, use their roles as is
            activeRoles = user.roles;
        }

        // Set the primary role for the user (this will be used by the frontend)
        user.role = firstRole.role;
        await user.save();
        const token = jwt.sign(
            {
                id: user._id,
                username: user.username,
                role: firstRole.role,
                team: firstRole.team || null
            },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        console.log('Login successful for user:', username, 'as', firstRole.role); // Debug log
        res.json({
            token,
            user: {
                id: user._id,
                username: user.username,
                name: user.name,
                role: firstRole.role,  // Primary role
                team: firstRole.team || null,
                memberType: user.memberType || null,
                roles: activeRoles,     // Only active/assigned roles
                programme: user.programme || null,
                mustChangePassword: !!user.mustChangePassword
            },
            session: req.sessionDoc || null
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ 
            message: 'Server error during login' 
        });
    }
};

exports.registerPanel = async (req, res) => {
    try {
        const { username, password, memberType } = req.body;

        // Check if user already exists
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(400).json({ message: 'User already exists' });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create new panel user
        const user = new User({
            username,
            password: hashedPassword,
            roles: [{ role: 'panel', team: null }],
            memberType: memberType || null
        });

        await user.save();

        res.status(201).json({ message: 'Panel member created successfully!' });
    } catch (error) {
        console.error('Error registering panel member:', error);
        res.status(500).json({ message: 'Server error during panel member registration' });
    }
};

// Get faculty (guide and panel members) for current session
exports.getFaculty = async (req, res) => {
    try {
        const query = {
            'roles.role': { $in: ['guide', 'panel'] }
        };
        if (req.sessionId) {
            query.session = req.sessionId;
        }
        const faculty = await User.find(query).select('username roles memberType name designation seniority');

        res.json(faculty);
    } catch (error) {
        console.error('Error fetching faculty:', error);
        res.status(500).json({ message: 'Server error fetching faculty' });
    }
};

exports.getProfile = async (req, res) => {
    try {
        // req.user is populated by the auth middleware
        const user = await User.findById(req.user.id).select('-password'); // Exclude password

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json(user);
    } catch (error) {
        console.error('Error fetching user profile:', error);
        res.status(500).json({ message: 'Server error fetching profile' });
    }
};

// Admin: Get all users
exports.getAllUsers = async (req, res) => {
    try {
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        let users = await User.find(sessionFilter).select('-password'); // Exclude password
        if (users.length === 0 && req.sessionId) {
            users = await User.find({ session: { $in: [null, undefined] } }).select('-password');
        }
        res.json(users);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Server error' });
    }
}; 

// Forgot Password: send OTP to user's email
exports.forgotPassword = async (req, res) => {
    try {
        const { identifier } = req.body; // username or email
        if (!identifier) {
            return res.status(400).json({ message: 'identifier is required' });
        }
        const user = await User.findOne({ $or: [{ username: identifier }, { email: identifier }] });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        if (!user.email) {
            return res.status(400).json({ message: 'User does not have an email on file' });
        }

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        user.otp = otp;
        user.otpExpiry = expiry;
        await user.save();

        await transporter.sendMail({
            from: 'cseceg24@gmail.com',
            to: user.email,
            subject: 'Password Reset OTP',
            html: `<p>Your OTP is: <strong>${otp}</strong></p><p>It is valid for 10 minutes.</p>`
        });

        return res.json({ message: 'OTP sent successfully' });
    } catch (error) {
        console.error('Forgot password error:', error);
        return res.status(500).json({ message: 'Failed to send OTP' });
    }
};

// Verify OTP (optional step if UI wants to verify before reset)
exports.verifyOtp = async (req, res) => {
    try {
        const { identifier, otp } = req.body;
        if (!identifier || !otp) {
            return res.status(400).json({ message: 'identifier and otp are required' });
        }
        const user = await User.findOne({ $or: [{ username: identifier }, { email: identifier }] });
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (!user.otp || !user.otpExpiry || user.otp !== otp || Date.now() > new Date(user.otpExpiry).getTime()) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        // Do not clear OTP here so it can be used once in reset; or clear and ask UI to call reset with new OTP.
        return res.json({ message: 'OTP verified' });
    } catch (error) {
        console.error('Verify OTP error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

// Reset password using OTP
exports.resetPasswordOtp = async (req, res) => {
    try {
        const { identifier, otp, newPassword } = req.body;
        if (!identifier || !otp || !newPassword) {
            return res.status(400).json({ message: 'identifier, otp and newPassword are required' });
        }
        const user = await User.findOne({ $or: [{ username: identifier }, { email: identifier }] });
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (!user.otp || !user.otpExpiry || user.otp !== otp || Date.now() > new Date(user.otpExpiry).getTime()) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(newPassword, salt);
        user.otp = null;
        user.otpExpiry = null;
        user.mustChangePassword = false;
        await user.save();

        return res.json({ message: 'Password reset successful' });
    } catch (error) {
        console.error('Reset password (OTP) error:', error);
        return res.status(500).json({ message: 'Failed to reset password' });
    }
};

exports.getReviewSettings = async (req, res) => {
    try {
        const { getReviewSettings } = require('../utils/reviewSettings');
        const programme = req.headers['x-selected-programme'] || (req.user ? req.user.programme : null);
        const settings = await getReviewSettings(programme, req.sessionId);
        return res.json(settings);
    } catch (error) {
        console.error('Error fetching review settings:', error);
        return res.status(500).json({ message: 'Server error fetching review settings' });
    }
};

// Dev-only: Verify credential pairs and resolve user display info & role category
exports.devResolveCredentials = async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
        return res.status(404).json({ message: 'Not found' });
    }
    try {
        const { credentials } = req.body;
        if (!Array.isArray(credentials)) {
            return res.status(400).json({ message: 'Invalid payload: credentials must be an array' });
        }

        const resolved = [];
        const rejected = [];

        for (const item of credentials) {
            const rawUsername = String(item?.username || '').trim();
            const rawPassword = item?.password !== undefined && item?.password !== null ? String(item.password) : '';

            if (!rawUsername || !rawPassword) {
                if (rawUsername) {
                    rejected.push({ username: rawUsername, reason: 'Missing password' });
                }
                continue;
            }

            const user = await User.findOne({
                $or: [{ username: rawUsername }, { email: rawUsername }]
            });

            if (!user) {
                rejected.push({ username: rawUsername, reason: 'User not found' });
                continue;
            }

            const isMatch = await bcrypt.compare(rawPassword, user.password);
            if (!isMatch) {
                rejected.push({ username: rawUsername, reason: 'Invalid credentials (incorrect password)' });
                continue;
            }

            const primaryRole = (user.roles && user.roles[0]?.role) || user.role;
            resolved.push({
                id: user._id,
                username: user.username,
                email: user.email || user.username,
                name: user.name || user.username,
                role: primaryRole,
                programme: user.programme || null,
                password: rawPassword
            });
        }

        return res.json({ resolved, rejected });
    } catch (error) {
        console.error('Error in devResolveCredentials:', error);
        return res.status(500).json({ message: 'Server error resolving dev credentials' });
    }
};
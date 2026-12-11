const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
    team: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Team',
        required: true,
        unique: true
    },
    studentAttendances: [{
        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        // Changed from static booleans to a dynamic array of components
        assessments: [{
            name: { 
                type: String, 
                required: true 
            }, // e.g., 'Review 1', 'Review 2', 'Viva', 'Midterm'
            isPresent: { 
                type: Boolean, 
                default: false 
            }
        }],
        attendedHours: {
            type: Number,
            default: 0,
            min: 0
        },
        reviewHours: {
            type: Map,
            of: Number,
            default: {}
        },
        attendancePercentage: {
            type: Number,
            default: 0,
            min: 0,
            max: 100
        }
    }],
    totalHours: {
        type: Number,
        default: 0,
        min: 0
    },
    guide: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    reviewDates: [{
        name: {
            type: String,
            required: true
        },
        date: {
            type: Date
        }
    }],
    isLocked: {
        type: Boolean,
        default: false
    },
    session: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Session',
        index: true
    },
    lastUpdated: {
        type: Date,
        default: Date.now
    }
});

// Pre-save hook to update the timestamp
attendanceSchema.pre('save', function(next) {
    this.lastUpdated = Date.now();
    next();
});

module.exports = mongoose.model('Attendance', attendanceSchema);
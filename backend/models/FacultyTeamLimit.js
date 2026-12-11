const mongoose = require('mongoose');

const facultyTeamLimitSchema = new mongoose.Schema({
    faculty: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    ugLimit: {
        type: Number,
        required: true,
        min: 1
    },
    pgLimit: {
        type: Number,
        required: true,
        min: 1
    },
    session: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Session',
        index: true
    }
}, {
    timestamps: true
});

facultyTeamLimitSchema.index({ faculty: 1, session: 1 }, { unique: true });

module.exports = mongoose.model('FacultyTeamLimit', facultyTeamLimitSchema);

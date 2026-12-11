const Team = require('../models/Team');
const exceljs = require('exceljs');

exports.exportZerothReviewAttendance = async (req, res) => {
    try {
        const { programme, reviewType } = req.query;
        if (!programme) {
            return res.status(400).json({ message: 'Programme name is required.' });
        }

        const type = reviewType || 'review0';
        let reviewLabel = 'Zeroth Review';
        if (type === 'viva') {
            reviewLabel = 'VIVA';
        } else if (type.startsWith('review')) {
            const num = type.replace('review', '');
            if (num === '0') {
                reviewLabel = 'Zeroth Review';
            } else if (num === '1') {
                reviewLabel = 'First Review';
            } else if (num === '2') {
                reviewLabel = 'Second Review';
            } else if (num === '3') {
                reviewLabel = 'Third Review';
            } else {
                reviewLabel = `Review ${num}`;
            }
        }

        // Fetch all teams for the given programme and session
        const sessionFilter = req.sessionId ? { session: req.sessionId } : {};
        let teams = await Team.find({ programme: programme, ...sessionFilter })
            .populate('teamLeader', 'name username')
            .populate('members', 'name username')
            .populate('guidePreference', 'name')
            .sort({ teamName: 1 });

        if ((!teams || teams.length === 0) && req.sessionId) {
            teams = await Team.find({ programme: programme })
                .populate('teamLeader', 'name username')
                .populate('members', 'name username')
                .populate('guidePreference', 'name')
                .sort({ teamName: 1 });
        }

        const workbook = new exceljs.Workbook();
        const worksheet = workbook.addWorksheet(`${reviewLabel} Attendance`);

        // Set column configurations (widths and keys)
        worksheet.columns = [
            { key: 'teamName', width: 22 },
            { key: 'guideName', width: 25 },
            { key: 'memberName', width: 28 },
            { key: 'rollNo', width: 16 },
            { key: 'signature', width: 20 },
            { key: 'date', width: 15 }
        ];

        // 1. Department & University Heading
        worksheet.mergeCells('A1:F1');
        const cellA1 = worksheet.getCell('A1');
        cellA1.value = 'DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING :: ANNA UNIVERSITY, CHENNAI 600025';
        cellA1.font = { name: 'Times New Roman', size: 14, bold: true };
        cellA1.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(1).height = 25;

        // 2. Programme Name Heading
        worksheet.mergeCells('A2:F2');
        const cellA2 = worksheet.getCell('A2');
        cellA2.value = programme;
        cellA2.font = { name: 'Times New Roman', size: 12, bold: true };
        cellA2.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(2).height = 20;

        // 3. Review Title Heading
        worksheet.mergeCells('A3:F3');
        const cellA3 = worksheet.getCell('A3');
        cellA3.value = `${reviewLabel} Attendance Sheet`;
        cellA3.font = { name: 'Times New Roman', size: 12, bold: true };
        cellA3.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(3).height = 20;

        // 4. Session Heading
        worksheet.mergeCells('A4:F4');
        const cellA4 = worksheet.getCell('A4');
        let sessionName = 'Session: June 2026 - April 2027';
        if (req.sessionId) {
            try {
                const Session = require('../models/Session');
                const sess = await Session.findById(req.sessionId);
                if (sess) {
                    sessionName = `Session: ${sess.academicYear}${sess.name ? ` (${sess.name})` : ''}`;
                }
            } catch (e) { }
        }
        cellA4.value = sessionName;
        cellA4.font = { name: 'Times New Roman', size: 12, bold: true };
        cellA4.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(4).height = 20;

        

        // Empty separator row
        worksheet.getRow(5).height = 15;

        // 6. Header Row
        const headerRow = worksheet.getRow(6);
        headerRow.values = [
            'Team No',
            'Guide',
            'Name',
            'Roll No',
            'Signature',
            'Date'
        ];
        headerRow.height = 24;
        headerRow.font = { name: 'Times New Roman', size: 11, bold: true };

        headerRow.eachCell((cell) => {
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFEFEFEF' } // Light gray fill
            };
            cell.border = {
                top: { style: 'thin' },
                left: { style: 'thin' },
                bottom: { style: 'thin' },
                right: { style: 'thin' }
            };
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        });

        // 7. Write Data Rows
        let currentRowNum = 7;
        for (const team of teams) {
            const members = [];
            if (team.teamLeader) {
                members.push(team.teamLeader);
            }
            if (team.members) {
                members.push(...team.members);
            }

            // Skip empty teams
            if (members.length === 0) continue;

            const startRow = currentRowNum;
            const endRow = startRow + members.length - 1;

            let teamDisplayName = team.teamName;
            const teamMatch = teamDisplayName.match(/Team\s+\d+/i);
            if (teamMatch) {
                teamDisplayName = teamMatch[0];
            }

            for (let i = 0; i < members.length; i++) {
                const member = members[i];
                const row = worksheet.getRow(currentRowNum);
                row.values = [
                    teamDisplayName,
                    team.guidePreference ? team.guidePreference.name : 'N/A',
                    member.name,
                    member.username,
                    '', // Empty for manual signature
                    ''  // Empty for manual date
                ];
                row.height = 22;

                row.eachCell((cell) => {
                    cell.font = { name: 'Times New Roman', size: 11 };
                    cell.border = {
                        top: { style: 'thin' },
                        left: { style: 'thin' },
                        bottom: { style: 'thin' },
                        right: { style: 'thin' }
                    };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                });

                currentRowNum++;
            }

            // Merge Team Name and Guide columns vertically for the team members
            if (members.length > 1) {
                worksheet.mergeCells(`A${startRow}:A${endRow}`);
                worksheet.mergeCells(`B${startRow}:B${endRow}`);
            }
        }

        // Send Excel file response
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        const filename = `${reviewLabel.replace(/\s+/g, '_')}_Attendance_${programme.replace(/\s+/g, '_')}.xlsx`;
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=${filename}`
        );

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error('Error exporting zeroth review attendance:', error);
        res.status(500).json({ message: 'Error generating attendance Excel sheet.' });
    }
};

// Shared helpers for Coordinator Downloads (scoped to active panel)
const formatReviewLabel = (reviewType) => {
    const type = String(reviewType || 'review1').toLowerCase();
    if (type === 'viva') return 'Viva Panel';
    if (type.startsWith('review')) {
        const num = type.replace('review', '');
        return `Review ${num}`;
    }
    return reviewType;
};

const extractTeamNumber = (teamName) => {
    if (!teamName) return '';
    const match = String(teamName).match(/Team\s+(\d+)/i) || String(teamName).match(/(\d+)\s*$/);
    return match ? match[1] : String(teamName);
};

const getTeamMembersFlat = (team) => {
    const list = [];
    const seen = new Set();
    if (team.teamLeader) {
        const idStr = String(team.teamLeader._id || team.teamLeader);
        seen.add(idStr);
        list.push(team.teamLeader);
    }
    if (Array.isArray(team.members)) {
        for (const m of team.members) {
            if (!m) continue;
            const idStr = String(m._id || m);
            if (!seen.has(idStr)) {
                seen.add(idStr);
                list.push(m);
            }
        }
    }
    return list;
};

const resolveCoordinatorPanelAndTeams = async (req) => {
    const Panel = require('../models/Panel');
    const Session = require('../models/Session');
    const mongoose = require('mongoose');

    const coordinatorId = req.user.id;
    const selectedPanelId = req.headers['x-selected-panel-id'];
    const programme = req.headers['x-selected-programme'] || req.query.programme || '';
    const sessionFilter = req.sessionId ? { session: req.sessionId } : {};

    let panel = null;
    if (selectedPanelId && mongoose.Types.ObjectId.isValid(selectedPanelId)) {
        panel = await Panel.findOne({
            _id: selectedPanelId,
            panelType: 'review',
            $or: [{ coordinator: coordinatorId }, { assistantCoordinators: coordinatorId }],
            ...sessionFilter
        });
    }
    if (!panel) {
        const fallbackQuery = {
            panelType: 'review',
            $or: [{ coordinator: coordinatorId }, { assistantCoordinators: coordinatorId }],
            ...sessionFilter
        };
        if (programme) fallbackQuery.programme = programme;
        panel = await Panel.findOne(fallbackQuery);
    }

    if (!panel) {
        return { errorStatus: 404, errorMessage: 'No active review panel found for this coordinator.' };
    }

    const teamFilter = { panel: panel._id };
    if (req.sessionId) teamFilter.session = req.sessionId;
    const teams = await Team.find(teamFilter)
        .populate('teamLeader', 'name username')
        .populate('members', 'name username')
        .populate('guidePreference', 'name');

    // Sort naturally by extracted team number
    teams.sort((a, b) => {
        const numA = parseInt(extractTeamNumber(a.teamName), 10);
        const numB = parseInt(extractTeamNumber(b.teamName), 10);
        if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
        return String(a.teamName || '').localeCompare(String(b.teamName || ''));
    });

    let sessionName = 'Current Session';
    const targetSessionId = req.sessionId || panel.session;
    if (targetSessionId) {
        try {
            const sess = await Session.findById(targetSessionId);
            if (sess) {
                sessionName = sess.name || sess.academicYear || sessionName;
            }
        } catch (e) {}
    }

    return { panel, teams, sessionName, targetSessionId };
};

const styleWorksheetBanner = (worksheet, lastColLetter, lines) => {
    lines.forEach((text, idx) => {
        const rowNum = idx + 1;
        worksheet.mergeCells(`A${rowNum}:${lastColLetter}${rowNum}`);
        const cell = worksheet.getCell(`A${rowNum}`);
        cell.value = text;
        cell.font = { name: 'Times New Roman', size: idx === 0 ? 13 : 11, bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(rowNum).height = idx === 0 ? 24 : 20;
    });
    worksheet.getRow(lines.length + 1).height = 12;
};

const styleHeaderRow = (row) => {
    row.height = 24;
    row.font = { name: 'Times New Roman', size: 11, bold: true };
    row.eachCell((cell) => {
        cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFEFEFEF' }
        };
        cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });
};

const styleDataRow = (row) => {
    row.height = 22;
    row.eachCell((cell) => {
        cell.font = { name: 'Times New Roman', size: 11 };
        cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });
};

const colNumberToLetter = (colNum) => {
    let dividend = colNum;
    let columnName = '';
    while (dividend > 0) {
        const modulo = (dividend - 1) % 26;
        columnName = String.fromCharCode(65 + modulo) + columnName;
        dividend = Math.floor((dividend - modulo) / 26);
    }
    return columnName;
};

// Coordinator Download: Blank printable attendance sheet scoped to active panel
exports.downloadPanelAttendance = async (req, res) => {
    try {
        const reviewType = req.query.reviewType || 'review1';
        const reviewLabel = formatReviewLabel(reviewType);
        const { panel, teams, sessionName, errorStatus, errorMessage } = await resolveCoordinatorPanelAndTeams(req);

        if (errorStatus) {
            return res.status(errorStatus).json({ message: errorMessage });
        }

        const workbook = new exceljs.Workbook();
        const worksheet = workbook.addWorksheet(`${reviewLabel} Attendance`);

        worksheet.columns = [
            { width: 12 }, // Team No.
            { width: 24 }, // Guide Name
            { width: 18 }, // Roll No.
            { width: 26 }, // Name
            { width: 20 }, // Signature
            { width: 16 }  // Date
        ];

        styleWorksheetBanner(worksheet, 'F', [
            'DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING :: ANNA UNIVERSITY, CHENNAI 600025',
            `${panel.programme || ''} — ${panel.name}`,
            `${reviewLabel} Attendance Sheet`,
            `Session: ${sessionName}`
        ]);

        const headerRow = worksheet.getRow(6);
        headerRow.values = ['Team No.', 'Guide Name', 'Roll No.', 'Name', 'Signature', 'Date'];
        styleHeaderRow(headerRow);

        let currentRowNum = 7;
        for (const team of teams) {
            const members = getTeamMembersFlat(team);
            if (members.length === 0) continue;

            const startRow = currentRowNum;
            const endRow = startRow + members.length - 1;
            const teamNo = extractTeamNumber(team.teamName);
            const guideName = team.guidePreference ? team.guidePreference.name : 'N/A';

            for (const member of members) {
                const row = worksheet.getRow(currentRowNum);
                row.values = [teamNo, guideName, member.username || '', member.name || '', '', ''];
                styleDataRow(row);
                currentRowNum++;
            }

            if (members.length > 1) {
                worksheet.mergeCells(`A${startRow}:A${endRow}`);
                worksheet.mergeCells(`B${startRow}:B${endRow}`);
            }
        }

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        const safePanel = String(panel.name || 'Panel').replace(/\s+/g, '_');
        const safeReview = reviewLabel.replace(/\s+/g, '_');
        res.setHeader('Content-Disposition', `attachment; filename=${safePanel}_${safeReview}_Attendance.xlsx`);

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error('Error in downloadPanelAttendance:', error);
        res.status(500).json({ message: 'Error generating panel attendance Excel sheet.' });
    }
};

// Coordinator Download: 3-sheet Marks Excel (Guide Mark, Coordinator Mark, Consolidated Marksheet)
exports.downloadPanelMarks = async (req, res) => {
    try {
        const Mark = require('../models/Mark');
        const MarkingScheme = require('../models/MarkingScheme');

        const reviewType = req.query.reviewType || 'review1';
        const reviewLabel = formatReviewLabel(reviewType);
        const { panel, teams, sessionName, targetSessionId, errorStatus, errorMessage } = await resolveCoordinatorPanelAndTeams(req);

        if (errorStatus) {
            return res.status(errorStatus).json({ message: errorMessage });
        }

        const sessionFilter = targetSessionId ? { session: targetSessionId } : {};

        // Fetch Guide and Panel/Coordinator marking schemes
        let guideScheme = await MarkingScheme.findOne({ panel: panel._id, slotType: reviewType, evaluatorType: 'guide', ...sessionFilter });
        if (!guideScheme && targetSessionId) {
            guideScheme = await MarkingScheme.findOne({ panel: panel._id, slotType: reviewType, evaluatorType: 'guide' });
        }
        let panelScheme = await MarkingScheme.findOne({ panel: panel._id, slotType: reviewType, evaluatorType: 'panel', ...sessionFilter });
        if (!panelScheme && targetSessionId) {
            panelScheme = await MarkingScheme.findOne({ panel: panel._id, slotType: reviewType, evaluatorType: 'panel' });
        }

        const guideComponents = guideScheme?.components || [];
        const guideMaxTotal = guideComponents.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0);
        const panelComponents = panelScheme?.components || [];
        const panelMaxTotal = panelComponents.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0);

        // Fetch marks for all teams in this panel for this reviewType
        const teamIds = teams.map(t => t._id);
        const allMarks = await Mark.find({
            team: { $in: teamIds },
            slotType: reviewType,
            ...sessionFilter
        });

        const guideMarksByStudent = new Map();
        const coordMarksByStudent = new Map();
        const coordinatorIdStr = panel.coordinator ? String(panel.coordinator) : null;

        for (const m of allMarks) {
            const sId = String(m.student);
            if (m.role === 'guide') {
                guideMarksByStudent.set(sId, m);
            } else if (m.role === 'panel' && coordinatorIdStr && String(m.markedBy) === coordinatorIdStr) {
                coordMarksByStudent.set(sId, m);
            }
        }

        const workbook = new exceljs.Workbook();

        // Helper to build Sheet 1 (Guide Mark) and Sheet 2 (Coordinator Mark)
        const buildComponentSheet = (sheetName, titleSuffix, components, maxTotal, marksMap) => {
            const ws = workbook.addWorksheet(sheetName);
            const totalCols = 4 + components.length + 1;
            const lastColLetter = colNumberToLetter(totalCols);

            ws.columns = [
                { width: 12 }, // Team No.
                { width: 24 }, // Guide Name
                { width: 18 }, // Roll No.
                { width: 26 }, // Name
                ...components.map(() => ({ width: 18 })),
                { width: 18 }  // Total Marks
            ];

            styleWorksheetBanner(ws, lastColLetter, [
                'DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING :: ANNA UNIVERSITY, CHENNAI 600025',
                `${panel.programme || ''} — ${panel.name}`,
                `${reviewLabel} — ${titleSuffix}`,
                `Session: ${sessionName}`
            ]);

            const headerRow = ws.getRow(6);
            headerRow.values = [
                'Team No.',
                'Guide Name',
                'Roll No.',
                'Name',
                ...components.map(c => `${c.name} (${c.maxMarks})`),
                maxTotal > 0 ? `Total Marks (${maxTotal})` : 'Total Marks'
            ];
            styleHeaderRow(headerRow);

            let currentRowNum = 7;
            for (const team of teams) {
                const members = getTeamMembersFlat(team);
                if (members.length === 0) continue;

                const startRow = currentRowNum;
                const endRow = startRow + members.length - 1;
                const teamNo = extractTeamNumber(team.teamName);
                const guideName = team.guidePreference ? team.guidePreference.name : 'N/A';

                for (const member of members) {
                    const markDoc = marksMap.get(String(member._id));
                    const compValues = components.map(comp => {
                        if (!markDoc || !Array.isArray(markDoc.components)) return '';
                        const found = markDoc.components.find(
                            mc => String(mc.name || '').trim().toLowerCase() === String(comp.name || '').trim().toLowerCase()
                        );
                        return found !== undefined && found.value !== undefined ? found.value : '';
                    });
                    const totalVal = markDoc && markDoc.totalMarks !== undefined ? markDoc.totalMarks : '';

                    const row = ws.getRow(currentRowNum);
                    row.values = [teamNo, guideName, member.username || '', member.name || '', ...compValues, totalVal];
                    styleDataRow(row);
                    currentRowNum++;
                }

                if (members.length > 1) {
                    ws.mergeCells(`A${startRow}:A${endRow}`);
                    ws.mergeCells(`B${startRow}:B${endRow}`);
                }
            }
        };

        // Sheet 1: Guide Mark
        buildComponentSheet('Guide Mark', 'Guide Marks', guideComponents, guideMaxTotal, guideMarksByStudent);

        // Sheet 2: Coordinator Mark
        buildComponentSheet('Coordinator Mark', 'Coordinator Marks', panelComponents, panelMaxTotal, coordMarksByStudent);

        // Sheet 3: Consolidated Marksheet
        const consolidatedWs = workbook.addWorksheet('Consolidated Marksheet');
        consolidatedWs.columns = [
            { width: 12 }, // Team No.
            { width: 24 }, // Guide Name
            { width: 18 }, // Roll No.
            { width: 26 }, // Name
            { width: 20 }, // Guide Mark
            { width: 22 }, // Coordinator Mark
            { width: 24 }  // Average Marks (out of 100)
        ];

        styleWorksheetBanner(consolidatedWs, 'G', [
            'DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING :: ANNA UNIVERSITY, CHENNAI 600025',
            `${panel.programme || ''} — ${panel.name}`,
            `${reviewLabel} — Consolidated Marksheet`,
            `Session: ${sessionName}`
        ]);

        const consHeaderRow = consolidatedWs.getRow(6);
        consHeaderRow.values = [
            'Team No.',
            'Guide Name',
            'Roll No.',
            'Name',
            guideMaxTotal > 0 ? `Guide Mark (${guideMaxTotal})` : 'Guide Mark',
            panelMaxTotal > 0 ? `Coordinator Mark (${panelMaxTotal})` : 'Coordinator Mark',
            'Average Marks (out of 100)'
        ];
        styleHeaderRow(consHeaderRow);

        let consRowNum = 7;
        for (const team of teams) {
            const members = getTeamMembersFlat(team);
            if (members.length === 0) continue;

            const startRow = consRowNum;
            const endRow = startRow + members.length - 1;
            const teamNo = extractTeamNumber(team.teamName);
            const guideName = team.guidePreference ? team.guidePreference.name : 'N/A';

            for (const member of members) {
                const sId = String(member._id);
                const gMark = guideMarksByStudent.get(sId);
                const cMark = coordMarksByStudent.get(sId);

                const gTotal = gMark && gMark.totalMarks !== undefined ? gMark.totalMarks : '';
                const cTotal = cMark && cMark.totalMarks !== undefined ? cMark.totalMarks : '';

                const gPct = gMark
                    ? (guideMaxTotal > 0 ? (Number(gMark.totalMarks) / guideMaxTotal) * 100 : (typeof gMark.percentage === 'number' ? gMark.percentage : null))
                    : null;
                const cPct = cMark
                    ? (panelMaxTotal > 0 ? (Number(cMark.totalMarks) / panelMaxTotal) * 100 : (typeof cMark.percentage === 'number' ? cMark.percentage : null))
                    : null;

                let avgOutOf100 = '';
                if (gPct !== null && cPct !== null) {
                    avgOutOf100 = Number(((gPct + cPct) / 2).toFixed(2));
                } else if (gPct !== null) {
                    avgOutOf100 = Number(gPct.toFixed(2));
                } else if (cPct !== null) {
                    avgOutOf100 = Number(cPct.toFixed(2));
                }

                const row = consolidatedWs.getRow(consRowNum);
                row.values = [teamNo, guideName, member.username || '', member.name || '', gTotal, cTotal, avgOutOf100];
                styleDataRow(row);
                consRowNum++;
            }

            if (members.length > 1) {
                consolidatedWs.mergeCells(`A${startRow}:A${endRow}`);
                consolidatedWs.mergeCells(`B${startRow}:B${endRow}`);
            }
        }

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        const safePanel = String(panel.name || 'Panel').replace(/\s+/g, '_');
        const safeReview = reviewLabel.replace(/\s+/g, '_');
        res.setHeader('Content-Disposition', `attachment; filename=${safePanel}_${safeReview}_Marks.xlsx`);

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error('Error in downloadPanelMarks:', error);
        res.status(500).json({ message: 'Error generating panel marks Excel workbook.' });
    }
};

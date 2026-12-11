import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { toast, useToasts } from '../../utils/toast';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

// Parse a single CSV line respecting quoted fields and escaped quotes ("")
const parseCsvLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"' && line[i + 1] === '"') {
                current += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                current += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                result.push(current.trim());
                current = '';
            } else {
                current += ch;
            }
        }
    }
    result.push(current.trim());
    return result;
};

const normalizeHeaderKey = (hdr) => String(hdr || '').replace(/\([^)]*\)/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

const resolveHeaderIndex = (headers, aliases) => {
    for (let i = 0; i < headers.length; i++) {
        if (aliases.includes(normalizeHeaderKey(headers[i]))) {
            return i;
        }
    }
    return -1;
};

const AllocationsDashboard = ({ programme }) => {
    const [teams, setTeams] = useState([]);
    const [guides, setGuides] = useState([]);
    const [students, setStudents] = useState([]);
    const [reviewPanels, setReviewPanels] = useState([]);
    const [vivaPanels, setVivaPanels] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    // Unified Modal state for auto-assign alerts and single-save capacity warnings
    const [warningModalOpen, setWarningModalOpen] = useState(false);
    const [warningModalSummary, setWarningModalSummary] = useState({ title: '', message: '', warnings: [] });
    const [autoAssigning, setAutoAssigning] = useState(false);

    // CSV Upload state
    const csvInputRef = useRef(null);
    const [csvPreview, setCsvPreview] = useState(null); // { fileName, hasReviewPanelColumn, rows: [] }
    const [savingCsv, setSavingCsv] = useState(false);
    const activeToasts = useToasts();
    const hasOpenErrorPrompt = activeToasts.some(t => t.type === 'error' && !t.isFadingOut);

    useEffect(() => {
        if (error) {
            toast.error(error, 0); // Stay visible until manually closed
            setError('');
        }
    }, [error]);

    useEffect(() => {
        if (message) {
            toast.success(message);
            setMessage('');
        }
    }, [message]);

    // Store allocations as a map: { teamId: { guideId, panelId } }
    const [allocations, setAllocations] = useState({});
    const [originalAllocations, setOriginalAllocations] = useState({});

    // Global floating tooltip state
    const [hoveredPanel, setHoveredPanel] = useState(null);
    const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

    // Search & Filter state
    const [searchFilters, setSearchFilters] = useState({
        teamName: '',
        leaderMembers: '',
        guide: '',
        panel: ''
    });
    const [activeSuggestionField, setActiveSuggestionField] = useState(null);
    const [suggestions, setSuggestions] = useState([]);

    const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };

    useEffect(() => {
        fetchData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [programme]);

    const getEffectiveProgramme = () => {
        if (programme) return programme;
        try {
            const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
            return storedUser.programme || '';
        } catch (e) {
            return '';
        }
    };

    const fetchData = async () => {
        setLoading(true);
        setError('');
        try {
            const effectiveProg = getEffectiveProgramme();
            const progParam = effectiveProg ? `?programme=${encodeURIComponent(effectiveProg)}` : '';
            const [teamsRes, facultyRes, panelsRes, studentsRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/admin/teams${progParam}`, { headers }),
                axios.get(`${SERVER_API_KEY}/api/auth/faculty`, { headers }),
                axios.get(`${SERVER_API_KEY}/api/panels${progParam}`, { headers }),
                axios.get(`${SERVER_API_KEY}/api/admin/student-list${progParam}`, { headers }).catch(() => ({ data: [] }))
            ]);

            const allTeams = teamsRes.data || [];
            setTeams(allTeams);
            setStudents(studentsRes.data || []);

            const internalGuides = (facultyRes.data || []).filter(f =>
                f && String(f.memberType).toLowerCase() !== 'external'
            );
            setGuides(internalGuides);

            const allPanels = panelsRes.data || [];
            setReviewPanels(allPanels.filter(p => p.panelType !== 'viva'));
            setVivaPanels(allPanels.filter(p => p.panelType === 'viva'));

            // Initialize allocations state - validate references against available dropdown options
            const initAllocations = {};
            allTeams.forEach(team => {
                const teamProg = (team.programme || 'UG').trim().toLowerCase();

                // 1. Validate Guide: Only consider allocated if the guide request is APPROVED by the guide
                const isApproved = team.status === 'approved';
                const guideVal = (team.guidePreference && isApproved) ? team.guidePreference._id || team.guidePreference : '';
                const hasValidGuide = guideVal && internalGuides.some(g => String(g._id) === String(guideVal));

                // 2. Validate Review Panel: must exist in filtered reviewPanels for this programme
                const panelVal = team.panel ? team.panel._id || team.panel : '';
                const progReviewPanels = allPanels.filter(p => p.panelType !== 'viva' && (p.programme || 'UG').trim().toLowerCase() === teamProg);
                const hasValidReviewPanel = panelVal && progReviewPanels.some(p => String(p._id) === String(panelVal));

                // 3. Validate Viva Panel: must exist in filtered vivaPanels for this programme
                const vivaVal = team.vivaPanel ? team.vivaPanel._id || team.vivaPanel : '';
                const progVivaPanels = allPanels.filter(p => p.panelType === 'viva' && (p.programme || 'UG').trim().toLowerCase() === teamProg);
                const hasValidVivaPanel = vivaVal && progVivaPanels.some(p => String(p._id) === String(vivaVal));

                initAllocations[team._id] = {
                    guideId: hasValidGuide ? String(guideVal) : '',
                    panelId: hasValidReviewPanel ? String(panelVal) : '',
                    vivaPanelId: hasValidVivaPanel ? String(vivaVal) : ''
                };
            });
            setAllocations(initAllocations);
            setOriginalAllocations(JSON.parse(JSON.stringify(initAllocations)));

        } catch (err) {
            console.error('Error fetching data:', err);
            setError(err.response?.data?.message || 'Failed to fetch dashboard data');
        } finally {
            setLoading(false);
        }
    };

    const handleAllocationChange = (teamId, field, value) => {
        setAllocations(prev => ({
            ...prev,
            [teamId]: {
                ...prev[teamId],
                [field]: value
            }
        }));
    };

    const getSuggestions = (field, value) => {
        if (!value) return [];
        const lowerVal = value.toLowerCase();
        let options = new Set();

        if (field === 'teamName') {
            teams.forEach(t => {
                if (t.teamName && t.teamName.toLowerCase().includes(lowerVal)) options.add(t.teamName);
            });
        } else if (field === 'leaderMembers') {
            teams.forEach(t => {
                if (t.teamLeader) {
                    if (t.teamLeader.name && t.teamLeader.name.toLowerCase().includes(lowerVal)) options.add(t.teamLeader.name);
                    if (t.teamLeader.username && t.teamLeader.username.toLowerCase().includes(lowerVal)) options.add(t.teamLeader.username);
                }
                if (t.members) {
                    t.members.forEach(m => {
                        if (m.name && m.name.toLowerCase().includes(lowerVal)) options.add(m.name);
                        if (m.username && m.username.toLowerCase().includes(lowerVal)) options.add(m.username);
                    });
                }
            });
        } else if (field === 'guide') {
            guides.forEach(g => {
                if (g.name && g.name.toLowerCase().includes(lowerVal)) options.add(g.name);
            });
            if ('No Guide'.toLowerCase().includes(lowerVal)) options.add('No Guide');
        } else if (field === 'panel') {
            reviewPanels.forEach(p => {
                if (p.name && p.name.toLowerCase().includes(lowerVal)) options.add(p.name);
            });
            if ('No Panel'.toLowerCase().includes(lowerVal)) options.add('No Panel');
        }

        return Array.from(options).slice(0, 8);
    };

    const handleFilterChange = (field, value) => {
        setSearchFilters(prev => ({ ...prev, [field]: value }));
        const newSuggestions = getSuggestions(field, value);
        if (newSuggestions.length > 0) {
            setActiveSuggestionField(field);
            setSuggestions(newSuggestions);
        } else {
            setActiveSuggestionField(null);
            setSuggestions([]);
        }
    };

    const applySearchFilters = (teamList) => {
        return teamList.filter(team => {
            const teamAlloc = allocations[team._id] || {};
            const teamNameMatch = !searchFilters.teamName || (team.teamName || '').toLowerCase().includes(searchFilters.teamName.toLowerCase());

            let lmMatch = true;
            if (searchFilters.leaderMembers) {
                const query = searchFilters.leaderMembers.toLowerCase();
                const membersList = [];
                if (team.teamLeader) {
                    membersList.push(team.teamLeader.name);
                    membersList.push(team.teamLeader.username);
                }
                if (team.members && team.members.length > 0) {
                    team.members.forEach(m => {
                        membersList.push(m.name);
                        membersList.push(m.username);
                    });
                }
                lmMatch = membersList.some(val => val && val.toLowerCase().includes(query));
            }

            let guideMatch = true;
            if (searchFilters.guide) {
                const query = searchFilters.guide.toLowerCase();
                const guide = guides.find(g => String(g._id) === String(teamAlloc.guideId));
                const guideName = guide ? guide.name : 'No Guide';
                guideMatch = guideName.toLowerCase().includes(query);
            }

            let panelMatch = true;
            if (searchFilters.panel) {
                const query = searchFilters.panel.toLowerCase();
                const panel = reviewPanels.find(p => String(p._id) === String(teamAlloc.panelId));
                const panelName = panel ? panel.name : 'No Panel';
                panelMatch = panelName.toLowerCase().includes(query);
            }

            return teamNameMatch && lmMatch && guideMatch && panelMatch;
        });
    };

    const handleSaveAll = async () => {
        setError('');
        setMessage('');
        const modifiedTeamIds = Object.keys(allocations).filter(teamId => hasChanges(teamId));
        if (modifiedTeamIds.length === 0) return;

        try {
            const results = await Promise.all(
                modifiedTeamIds.map(async (teamId) => {
                    const { guideId, panelId, vivaPanelId } = allocations[teamId];
                    const res = await axios.put(`${SERVER_API_KEY}/api/admin/allocations/${teamId}`, {
                        guideId: guideId || null,
                        panelId: panelId || null,
                        vivaPanelId: vivaPanelId || null
                    }, { headers });

                    const teamInfo = teams.find(t => t._id === teamId);
                    return {
                        teamName: teamInfo ? teamInfo.teamName : 'Unknown Team',
                        warnings: res.data.warnings || []
                    };
                })
            );

            // Consolidate warnings
            const allWarnings = [];
            results.forEach(res => {
                if (res.warnings && res.warnings.length > 0) {
                    allWarnings.push(...res.warnings.map(w => `[${res.teamName}] ${w}`));
                }
            });

            if (allWarnings.length > 0) {
                setWarningModalSummary({
                    title: 'Allocations Saved with Warnings',
                    message: 'All allocations have been successfully updated, but some capacity constraints were exceeded.',
                    warnings: allWarnings
                });
                setWarningModalOpen(true);
            } else {
                setMessage('All allocations saved successfully!');
                setTimeout(() => setMessage(''), 5000);
            }

            // Sync original allocations state
            setOriginalAllocations(JSON.parse(JSON.stringify(allocations)));
            fetchData();
        } catch (err) {
            console.error('Error saving all allocations:', err);
            setError(err.response?.data?.message || 'Failed to save all allocations');
        }
    };

    const handleCancel = (teamId) => {
        setAllocations(prev => ({
            ...prev,
            [teamId]: { ...originalAllocations[teamId] }
        }));
    };

    const handleRemove = async (teamId) => {
        if (!window.confirm('Are you sure you want to completely remove and delete this team?')) return;

        setError('');
        setMessage('');
        try {
            await axios.delete(`${SERVER_API_KEY}/api/admin/teams/${teamId}`, { headers });
            setMessage('Team successfully removed and deleted.');
            setTimeout(() => setMessage(''), 5000);
            fetchData();
        } catch (err) {
            console.error('Error deleting team:', err);
            setError(err.response?.data?.message || 'Failed to delete team.');
        }
    };

    const handleAutoAssignGuides = async () => {
        setAutoAssigning(true);
        setError('');
        try {
            const res = await axios.post(`${SERVER_API_KEY}/api/admin/auto-assign-guides`, { programme }, { headers });
            setWarningModalSummary({
                title: 'Guide Auto-Assignment Complete',
                message: res.data.message,
                warnings: res.data.warnings || []
            });
            setWarningModalOpen(true);
            fetchData();
        } catch (err) {
            console.error('Error auto-assigning guides:', err);
            setError(err.response?.data?.message || 'Failed to auto-assign guides.');
        } finally {
            setAutoAssigning(false);
        }
    };

    const handleAutoAssign = async (type = 'review') => {
        setAutoAssigning(true);
        setError('');
        try {
            const res = await axios.post(`${SERVER_API_KEY}/api/admin/auto-assign-panels`, { panelType: type, programme }, { headers });
            setWarningModalSummary({
                title: `${type === 'viva' ? 'Viva Panel' : 'Review Panel'} Auto-Assignment Complete`,
                message: res.data.message,
                warnings: res.data.warnings || []
            });
            setWarningModalOpen(true);
            fetchData();
        } catch (err) {
            console.error('Error auto-assigning panels:', err);
            setError(err.response?.data?.message || 'Failed to auto-assign panels.');
        } finally {
            setAutoAssigning(false);
        }
    };

    const hasChanges = (teamId) => {
        const current = allocations[teamId];
        const original = originalAllocations[teamId];
        return current && original && (current.guideId !== original.guideId || current.panelId !== original.panelId || current.vivaPanelId !== original.vivaPanelId);
    };

    const handleMouseEnterPanel = (e, panelId, type) => {
        const allPanels = type === 'viva' ? vivaPanels : reviewPanels;
        const panelObj = allPanels.find(p => p._id === panelId);
        if (panelObj) {
            setHoveredPanel(panelObj);
            updateTooltipPosition(e);
        }
    };

    const updateTooltipPosition = (e) => {
        setTooltipPos({
            x: e.clientX + 15,
            y: e.clientY + 15
        });
    };

    const handleMouseLeavePanel = () => {
        setHoveredPanel(null);
    };

    // Resolve user strictly by registration number / username or email
    const resolveByIdentifier = (rawIdentifier, pool, mode = 'regNo') => {
        const raw = String(rawIdentifier || '').trim();
        if (!raw) return null;
        const lower = raw.toLowerCase();

        if (mode === 'email') {
            return pool.find(u =>
                (u.email && u.email.trim().toLowerCase() === lower) ||
                (u.username && u.username.trim().toLowerCase() === lower)
            ) || null;
        }

        // Reg No lookup (username)
        return pool.find(u => u.username && u.username.trim().toLowerCase() === lower) || null;
    };

    const handleDownloadCsvTemplate = () => {
        const templateRows = [
            'Team No,Team Leader Reg No,Members Reg No (Leader should not be in member list),Guide Email,Review Panel(Optional)',
            '1,2021CS1001,"2021CS1002, 2021CS1003",kate@univ.edu,1',
            '2,2021CS1004,,lana@univ.edu,'
        ];
        const csvContent = templateRows.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const progSlug = getEffectiveProgramme()
            ? `_${getEffectiveProgramme().replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase()}`
            : '';
        link.setAttribute('download', `team_guide_allocations${progSlug}_template.csv`);
        document.body.appendChild(link);
        link.click();
        link.parentNode.removeChild(link);
        window.URL.revokeObjectURL(url);
    };

    const handleCsvFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const rawText = String(event.target?.result || '').replace(/^\uFEFF/, '');
                const lines = rawText.split(/\r?\n/).filter(l => l.trim() !== '');
                if (lines.length < 2) {
                    setError('CSV file must contain a header row and at least one data row.');
                    return;
                }

                const headersRow = parseCsvLine(lines[0]);
                const teamNameIdx = resolveHeaderIndex(headersRow, ['teamno', 'teamnumber', 'teamname', 'team']);
                const leaderIdx = resolveHeaderIndex(headersRow, ['teamleaderregno', 'leaderregno', 'teamleaderrollno', 'teamleadername', 'teamleader', 'leader']);
                const membersIdx = resolveHeaderIndex(headersRow, ['membersregno', 'memberregno', 'membersrollno', 'membersname', 'members', 'membernames', 'member']);
                const guideIdx = resolveHeaderIndex(headersRow, ['guideemail', 'guideemailid', 'guide', 'guidename', 'supervisor']);
                const panelIdx = resolveHeaderIndex(headersRow, ['reviewpanel', 'reviewpanelno', 'reviewpanelname', 'panel', 'panelno', 'panelname']);

                if (teamNameIdx === -1 || leaderIdx === -1 || membersIdx === -1 || guideIdx === -1) {
                    setError('Invalid CSV headers. Required columns: Team No, Team Leader Reg No, Members Reg No, Guide Email (Review Panel is optional).');
                    return;
                }

                const hasReviewPanelColumn = panelIdx !== -1;
                const displayProg = getEffectiveProgramme() || 'B.E. CSE';
                const effectiveProg = displayProg.trim().toLowerCase();
                const progReviewPanels = reviewPanels.filter(p =>
                    !p.programme || p.programme.trim().toLowerCase() === effectiveProg
                );

                // Track existing team names and student memberships across DB teams and CSV rows
                const existingTeamNames = new Set(
                    teams.map(t => (t.teamName || '').trim().toLowerCase()).filter(Boolean)
                );
                const studentTeamMap = new Map(); // studentId -> teamName
                const studentRegTeamMap = new Map(); // lowercase username -> teamName
                teams.forEach(t => {
                    if (t.teamLeader) {
                        if (t.teamLeader._id) studentTeamMap.set(String(t.teamLeader._id), t.teamName);
                        if (t.teamLeader.username) studentRegTeamMap.set(t.teamLeader.username.trim().toLowerCase(), t.teamName);
                    }
                    (t.members || []).forEach(m => {
                        if (!m) return;
                        if (m._id) studentTeamMap.set(String(m._id), t.teamName);
                        if (m.username) studentRegTeamMap.set(m.username.trim().toLowerCase(), t.teamName);
                    });
                });

                const seenCsvTeamNames = new Set();
                const seenCsvStudents = new Map(); // studentId -> teamName
                const seenCsvStudentTokens = new Map(); // lowercase raw roll -> teamName

                const parsedRows = [];
                for (let i = 1; i < lines.length; i++) {
                    const cols = parseCsvLine(lines[i]);
                    if (cols.every(c => !c.trim())) continue;

                    const rawTeamNo = (cols[teamNameIdx] || '').trim();
                    const teamLeaderRegNo = (cols[leaderIdx] || '').trim();
                    const rawMembersText = (cols[membersIdx] || '').trim();
                    const membersRegNos = rawMembersText
                        ? rawMembersText.split(/[;,]/).map(s => s.trim()).filter(Boolean)
                        : [];
                    const guideEmail = (cols[guideIdx] || '').trim();
                    const rawPanelNo = hasReviewPanelColumn ? (cols[panelIdx] || '').trim() : '';

                    const rowErrors = [];
                    let teamName = '';
                    if (!rawTeamNo) {
                        rowErrors.push('Team No is required');
                    } else if (!/^\d+$/.test(rawTeamNo)) {
                        rowErrors.push(`Team No "${rawTeamNo}" must be a positive integer (e.g. 1, 2)`);
                        teamName = rawTeamNo;
                    } else {
                        teamName = `${displayProg} Team ${parseInt(rawTeamNo, 10)}`;
                        const teamNameKey = teamName.toLowerCase();
                        if (existingTeamNames.has(teamNameKey)) {
                            rowErrors.push(`Team "${teamName}" already exists`);
                        } else if (seenCsvTeamNames.has(teamNameKey)) {
                            rowErrors.push(`Duplicate Team "${teamName}" in CSV`);
                        } else {
                            seenCsvTeamNames.add(teamNameKey);
                        }
                    }

                    let resolvedGuide = null;
                    if (guideEmail && guideEmail.toLowerCase() !== 'no guide') {
                        const gUser = resolveByIdentifier(guideEmail, guides, 'email');
                        if (!gUser) {
                            rowErrors.push(`Guide email "${guideEmail}" not found`);
                        } else {
                            resolvedGuide = gUser;
                        }
                    }

                    let resolvedPanel = null;
                    let resolvedPanelLabel = '';
                    if (hasReviewPanelColumn && rawPanelNo && rawPanelNo.toLowerCase() !== 'no panel') {
                        if (!/^\d+$/.test(rawPanelNo)) {
                            rowErrors.push(`Review Panel "${rawPanelNo}" must be an integer (e.g. 1, 2)`);
                            resolvedPanelLabel = rawPanelNo;
                        } else {
                            const expectedPanelName = `${displayProg} Panel ${parseInt(rawPanelNo, 10)}`;
                            resolvedPanel = progReviewPanels.find(p =>
                                (p.name || '').trim().toLowerCase() === expectedPanelName.toLowerCase()
                            );
                            if (!resolvedPanel) {
                                rowErrors.push(`Review Panel "${expectedPanelName}" not found`);
                                resolvedPanelLabel = expectedPanelName;
                            } else {
                                resolvedPanelLabel = resolvedPanel.name;
                            }
                        }
                    }

                    // Validate Team Leader by Reg No
                    let leaderUser = null;
                    if (!teamLeaderRegNo) {
                        rowErrors.push('Team Leader Reg No is required');
                    } else if (students.length > 0) {
                        leaderUser = resolveByIdentifier(teamLeaderRegNo, students, 'regNo');
                        if (!leaderUser) {
                            rowErrors.push(`Team Leader Reg No "${teamLeaderRegNo}" not found`);
                        } else {
                            const lId = String(leaderUser._id);
                            const inOtherTeam = studentTeamMap.get(lId);
                            const dupCsvTeam = seenCsvStudents.get(lId);
                            if (inOtherTeam) {
                                rowErrors.push(`Leader "${leaderUser.username}" already in "${inOtherTeam}"`);
                            } else if (dupCsvTeam) {
                                rowErrors.push(`Leader "${leaderUser.username}" duplicated in CSV ("${dupCsvTeam}")`);
                            } else if (teamName) {
                                seenCsvStudents.set(lId, teamName);
                            }
                        }
                    } else {
                        const key = teamLeaderRegNo.toLowerCase();
                        const inOtherTeam = studentRegTeamMap.get(key);
                        const dupCsvTeam = seenCsvStudentTokens.get(key);
                        if (inOtherTeam) {
                            rowErrors.push(`Leader "${teamLeaderRegNo}" already in "${inOtherTeam}"`);
                        } else if (dupCsvTeam) {
                            rowErrors.push(`Leader "${teamLeaderRegNo}" duplicated in CSV ("${dupCsvTeam}")`);
                        } else if (teamName) {
                            seenCsvStudentTokens.set(key, teamName);
                        }
                    }

                    // Validate Members by Reg No
                    const resolvedMemberLabels = [];
                    if (membersRegNos.length > 0) {
                        membersRegNos.forEach(mReg => {
                            if (students.length > 0) {
                                const mUser = resolveByIdentifier(mReg, students, 'regNo');
                                if (!mUser) {
                                    rowErrors.push(`Member Reg No "${mReg}" not found`);
                                    resolvedMemberLabels.push(mReg);
                                } else {
                                    const mId = String(mUser._id);
                                    if (leaderUser && mId === String(leaderUser._id)) {
                                        return;
                                    }
                                    resolvedMemberLabels.push(`${mUser.name} (${mUser.username})`);
                                    const inOtherTeam = studentTeamMap.get(mId);
                                    const dupCsvTeam = seenCsvStudents.get(mId);
                                    if (inOtherTeam) {
                                        rowErrors.push(`Member "${mUser.username}" already in "${inOtherTeam}"`);
                                    } else if (dupCsvTeam) {
                                        rowErrors.push(`Member "${mUser.username}" duplicated in CSV ("${dupCsvTeam}")`);
                                    } else if (teamName) {
                                        seenCsvStudents.set(mId, teamName);
                                    }
                                }
                            } else {
                                const key = mReg.toLowerCase();
                                if (key === teamLeaderRegNo.toLowerCase()) return;
                                resolvedMemberLabels.push(mReg);
                                const inOtherTeam = studentRegTeamMap.get(key);
                                const dupCsvTeam = seenCsvStudentTokens.get(key);
                                if (inOtherTeam) {
                                    rowErrors.push(`Member "${mReg}" already in "${inOtherTeam}"`);
                                } else if (dupCsvTeam) {
                                    rowErrors.push(`Member "${mReg}" duplicated in CSV ("${dupCsvTeam}")`);
                                } else if (teamName) {
                                    seenCsvStudentTokens.set(key, teamName);
                                }
                            }
                        });
                    }

                    parsedRows.push({
                        rowNumber: i + 1,
                        rawTeamNo,
                        teamName,
                        teamLeaderRegNo,
                        resolvedLeaderDisplay: leaderUser ? `${leaderUser.name} (${leaderUser.username})` : teamLeaderRegNo,
                        membersRegNos,
                        rawMembersText: resolvedMemberLabels.length > 0 ? resolvedMemberLabels.join(', ') : rawMembersText,
                        guideEmail,
                        rawPanelNo,
                        hasReviewPanelColumn,
                        resolvedGuideName: resolvedGuide ? `${resolvedGuide.name} (${resolvedGuide.email || resolvedGuide.username})` : '',
                        resolvedPanelName: resolvedPanelLabel,
                        errors: rowErrors
                    });
                }

                if (parsedRows.length === 0) {
                    setError('No data rows found in the uploaded CSV file.');
                    return;
                }

                setCsvPreview({
                    fileName: file.name,
                    hasReviewPanelColumn,
                    rows: parsedRows
                });

                const invalidRowsList = parsedRows.filter(r => r.errors.length > 0);
                const invalidCount = invalidRowsList.length;
                const validCount = parsedRows.length - invalidCount;
                if (invalidCount > 0) {
                    const errorStatements = invalidRowsList.map(
                        r => `Row ${r.rowNumber} (${r.teamName || 'Unnamed'}): ${r.errors.join('; ')}`
                    );
                    setError(`CSV validation issues (${validCount} valid, ${invalidCount} invalid):\n${errorStatements.join('\n')}`);
                } else {
                    setMessage(`Loaded ${parsedRows.length} row(s) from "${file.name}". Review the preview below and click Save.`);
                }
            } catch (parseErr) {
                console.error('Error parsing CSV:', parseErr);
                setError('Failed to parse CSV file. Please check the file format.');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const handleSaveCsvUpload = async () => {
        if (!csvPreview || !csvPreview.rows.length || hasOpenErrorPrompt) return;
        const validRows = csvPreview.rows.filter(r => r.errors.length === 0);
        const invalidRows = csvPreview.rows.filter(r => r.errors.length > 0);

        if (validRows.length === 0) {
            setError('No valid rows to save. All rows contain existing teams/students or errors.');
            return;
        }

        setSavingCsv(true);
        setError('');
        setMessage('');
        try {
            const payload = {
                programme: getEffectiveProgramme(),
                rows: validRows.map(r => ({
                    rowNumber: r.rowNumber,
                    teamNo: r.rawTeamNo,
                    teamName: r.teamName,
                    teamLeaderRegNo: r.teamLeaderRegNo,
                    membersRegNos: r.membersRegNos,
                    guideEmail: r.guideEmail,
                    reviewPanelNo: r.rawPanelNo,
                    hasReviewPanelColumn: r.hasReviewPanelColumn
                }))
            };

            const res = await axios.post(`${SERVER_API_KEY}/api/admin/allocations/bulk-csv`, payload, { headers });
            const { message: respMsg, warnings = [], errors = [] } = res.data || {};
            const skippedMessages = invalidRows.map(
                r => `Row ${r.rowNumber} (${r.teamName || 'Unnamed'}) skipped: ${r.errors.join('; ')}`
            );
            const combinedAlerts = [...warnings, ...errors, ...skippedMessages];

            if (combinedAlerts.length > 0) {
                setWarningModalSummary({
                    title: 'CSV Upload Saved',
                    message: invalidRows.length > 0
                        ? `Saved ${validRows.length} valid row(s); skipped ${invalidRows.length} invalid row(s).`
                        : (respMsg || 'CSV data processed.'),
                    warnings: combinedAlerts
                });
                setWarningModalOpen(true);
            } else {
                setMessage(respMsg || 'CSV allocations saved successfully!');
            }

            setCsvPreview(null);
            await fetchData();
        } catch (err) {
            console.error('Error saving CSV allocations:', err);
            const serverMsg = err.response?.data?.message;
            const status = err.response?.status;
            setError(
                serverMsg ||
                (status === 404
                    ? 'Bulk CSV save route not found (404). Please restart the backend server and try again.'
                    : `Failed to save CSV allocations (${status ? `HTTP ${status}` : err.message}).`)
            );
        } finally {
            setSavingCsv(false);
        }
    };

    if (loading) {
        return <div className="flex justify-center items-center h-64"><div className="text-lg text-gray-600">Loading...</div></div>;
    }

    const validCsvRowsCount = csvPreview ? csvPreview.rows.filter(r => r.errors.length === 0).length : 0;
    const hasCsvErrors = csvPreview ? csvPreview.rows.some(r => r.errors.length > 0) : false;

    return (
        <div className="bg-white p-6 rounded-lg shadow space-y-4 relative">
            <div className="flex flex-col gap-3">
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-semibold">Allocations Dashboard</h2>
                    <div className="flex space-x-2">
                        <button
                            onClick={handleSaveAll}
                            disabled={Object.keys(allocations).filter(teamId => hasChanges(teamId)).length === 0}
                            className={`px-4 py-2 rounded font-medium transition duration-200 ${Object.keys(allocations).filter(teamId => hasChanges(teamId)).length > 0
                                ? 'bg-green-600 hover:bg-green-700 text-white shadow-sm hover:shadow'
                                : 'bg-gray-150 text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            Save All Changes ({Object.keys(allocations).filter(teamId => hasChanges(teamId)).length})
                        </button>
                    </div>
                </div>

                {/* CSV Upload Toolbar below Save All Changes */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleDownloadCsvTemplate}
                            className="px-3 py-1.5 rounded text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
                        >
                            Download CSV Template
                        </button>
                        <input
                            ref={csvInputRef}
                            type="file"
                            accept=".csv"
                            onChange={handleCsvFileUpload}
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={() => csvInputRef.current?.click()}
                            className="px-3 py-1.5 rounded text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition shadow-xs"
                        >
                            Upload CSV (Bulk Team-Guide)
                        </button>
                    </div>
                </div>
            </div>

            {/* CSV Upload Preview Section (shown after upload before saving to DB) */}
            {csvPreview && (
                <div className="border border-[#2c4166] rounded-xl bg-[#162238] p-4 space-y-3 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#243554] pb-3">
                        <div>
                            <h3 className="text-sm font-bold text-slate-100">
                                Uploaded CSV Preview: <span className="text-blue-400">{csvPreview.fileName}</span>
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                                {validCsvRowsCount} of {csvPreview.rows.length} row(s) valid
                                {!csvPreview.hasReviewPanelColumn && ' · Review Panel column omitted (optional)'}
                                {hasCsvErrors && (
                                    <span className="ml-2 text-rose-400 font-semibold">
                                        · Invalid rows highlighted in red will be skipped on Save
                                    </span>
                                )}
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleSaveCsvUpload}
                                disabled={savingCsv || hasOpenErrorPrompt}
                                title={hasOpenErrorPrompt ? 'Close the error prompt first before saving' : 'Save valid rows'}
                                className={`px-4 py-1.5 rounded text-xs font-bold transition shadow-xs ${savingCsv || hasOpenErrorPrompt
                                        ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                                        : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                                    }`}
                            >
                                {savingCsv ? 'Saving...' : `Save (${validCsvRowsCount})`}
                            </button>
                            <button
                                type="button"
                                onClick={() => setCsvPreview(null)}
                                disabled={savingCsv}
                                className="px-3 py-1.5 rounded text-xs font-semibold bg-[#0d1526] border border-[#2c4166] text-slate-200 hover:bg-[#1e2d4a] transition"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>

                    <div className="overflow-x-auto border border-[#243554] rounded-lg bg-[#0d1526] max-h-80 overflow-y-auto">
                        <table className="min-w-full divide-y divide-[#243554] text-xs">
                            <thead className="bg-[#111b2e] sticky top-0">
                                <tr className="text-left font-bold text-blue-200 uppercase tracking-wider">
                                    <th className="px-3 py-2 text-center w-10">SNo</th>
                                    <th className="px-3 py-2">Team Name</th>
                                    <th className="px-3 py-2">Team Leader (Reg No)</th>
                                    <th className="px-3 py-2">Members (Reg No)</th>
                                    <th className="px-3 py-2">Guide (Email)</th>
                                    <th className="px-3 py-2">Review Panel</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1e2d48]">
                                {csvPreview.rows.map((row, idx) => {
                                    const isInvalid = row.errors.length > 0;
                                    return (
                                        <tr
                                            key={idx}
                                            className={
                                                isInvalid
                                                    ? 'bg-[#3b1220] hover:bg-[#4a1729]'
                                                    : 'bg-[#0d1526] hover:bg-[#162238]'
                                            }
                                        >
                                            <td className={`px-3 py-2 text-center font-medium ${isInvalid ? 'text-rose-200' : 'text-blue-300'}`}>
                                                {idx + 1}
                                            </td>
                                            <td className={`px-3 py-2 font-semibold ${isInvalid ? 'text-rose-100' : 'text-slate-100'}`}>
                                                <span>{row.teamName || '—'}</span>
                                            </td>
                                            <td className={`px-3 py-2 ${isInvalid ? 'text-rose-100' : 'text-slate-200'}`}>
                                                {row.resolvedLeaderDisplay || '—'}
                                            </td>
                                            <td className={`px-3 py-2 ${isInvalid ? 'text-rose-200' : 'text-slate-300'}`}>
                                                {row.rawMembersText || '—'}
                                            </td>
                                            <td className={`px-3 py-2 ${isInvalid ? 'text-rose-100' : 'text-slate-200'}`}>
                                                {row.resolvedGuideName || row.guideEmail || '—'}
                                            </td>
                                            <td className={`px-3 py-2 ${isInvalid ? 'text-rose-200' : 'text-slate-300'}`}>
                                                {csvPreview.hasReviewPanelColumn
                                                    ? (row.resolvedPanelName || row.rawPanelNo || '—')
                                                    : <span className="text-slate-400 italic">Not in CSV</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}



            {teams.length === 0 ? (
                <p className="text-slate-500 font-medium">No teams found.</p>
            ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-md bg-white pb-20">
                    <table className="min-w-full divide-y divide-slate-200 bg-white">
                        <thead className="bg-slate-100/80">
                            <tr className="text-left text-xs font-bold text-slate-600 uppercase tracking-wider">
                                <th className="px-4 py-3.5 border-b border-slate-200">Team Name</th>
                                <th className="px-4 py-3.5 border-b border-slate-200">Leader</th>
                                <th className="px-4 py-3.5 border-b border-slate-200">Members</th>
                                <th className="px-4 py-3.5 border-b border-slate-200">
                                    <div className="flex flex-col space-y-1">
                                        <span>Guide</span>
                                        <button onClick={handleAutoAssignGuides} disabled={autoAssigning} className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-1 rounded hover:bg-indigo-200 disabled:opacity-50 w-fit">Auto Assign</button>
                                    </div>
                                </th>
                                <th className="px-4 py-3.5 border-b border-slate-200">
                                    <div className="flex flex-col space-y-1">
                                        <span>Review Panel</span>
                                        <button onClick={() => handleAutoAssign('review')} disabled={autoAssigning} className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-1 rounded hover:bg-indigo-200 disabled:opacity-50 w-fit">Auto Assign</button>
                                    </div>
                                </th>
                                <th className="px-4 py-3.5 text-center border-b border-slate-200">Actions</th>
                            </tr>
                            <tr className="bg-slate-50 border-b border-slate-200">
                                <th className="px-4 py-2 relative">
                                    <input
                                        type="text"
                                        placeholder="Search Team Name"
                                        value={searchFilters.teamName}
                                        onChange={(e) => handleFilterChange('teamName', e.target.value)}
                                        onFocus={() => { if (searchFilters.teamName) handleFilterChange('teamName', searchFilters.teamName); }}
                                        onBlur={() => setTimeout(() => setActiveSuggestionField(null), 200)}
                                        className="w-full text-xs p-1.5 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-normal"
                                    />
                                    {activeSuggestionField === 'teamName' && suggestions.length > 0 && (
                                        <ul className="absolute z-50 w-[90%] bg-white border border-slate-200 shadow-lg rounded mt-1 max-h-40 overflow-y-auto">
                                            {suggestions.map((s, i) => (
                                                <li key={i} className="px-3 py-1.5 hover:bg-indigo-50 cursor-pointer text-xs font-normal" onMouseDown={() => { setSearchFilters(p => ({ ...p, teamName: s })); setActiveSuggestionField(null); }}>{s}</li>
                                            ))}
                                        </ul>
                                    )}
                                </th>
                                <th colSpan="2" className="px-4 py-2 relative text-center">
                                    <div className="mx-auto w-3/4">
                                        <input
                                            type="text"
                                            placeholder="name or roll no"
                                            value={searchFilters.leaderMembers}
                                            onChange={(e) => handleFilterChange('leaderMembers', e.target.value)}
                                            onFocus={() => { if (searchFilters.leaderMembers) handleFilterChange('leaderMembers', searchFilters.leaderMembers); }}
                                            onBlur={() => setTimeout(() => setActiveSuggestionField(null), 200)}
                                            className="w-full text-xs p-1.5 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-normal"
                                        />
                                        {activeSuggestionField === 'leaderMembers' && suggestions.length > 0 && (
                                            <ul className="absolute z-50 w-3/4 bg-white border border-slate-200 shadow-lg rounded mt-1 max-h-40 overflow-y-auto text-left mx-auto left-0 right-0">
                                                {suggestions.map((s, i) => (
                                                    <li key={i} className="px-3 py-1.5 hover:bg-indigo-50 cursor-pointer text-xs font-normal" onMouseDown={() => { setSearchFilters(p => ({ ...p, leaderMembers: s })); setActiveSuggestionField(null); }}>{s}</li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </th>
                                <th className="px-4 py-2 relative">
                                    <input
                                        type="text"
                                        placeholder="Search Guide"
                                        value={searchFilters.guide}
                                        onChange={(e) => handleFilterChange('guide', e.target.value)}
                                        onFocus={() => { if (searchFilters.guide) handleFilterChange('guide', searchFilters.guide); }}
                                        onBlur={() => setTimeout(() => setActiveSuggestionField(null), 200)}
                                        className="w-full text-xs p-1.5 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-normal"
                                    />
                                    {activeSuggestionField === 'guide' && suggestions.length > 0 && (
                                        <ul className="absolute z-50 w-[90%] bg-white border border-slate-200 shadow-lg rounded mt-1 max-h-40 overflow-y-auto">
                                            {suggestions.map((s, i) => (
                                                <li key={i} className="px-3 py-1.5 hover:bg-indigo-50 cursor-pointer text-xs font-normal" onMouseDown={() => { setSearchFilters(p => ({ ...p, guide: s })); setActiveSuggestionField(null); }}>{s}</li>
                                            ))}
                                        </ul>
                                    )}
                                </th>
                                <th className="px-4 py-2 relative">
                                    <input
                                        type="text"
                                        placeholder="Search Review Panel"
                                        value={searchFilters.panel}
                                        onChange={(e) => handleFilterChange('panel', e.target.value)}
                                        onFocus={() => { if (searchFilters.panel) handleFilterChange('panel', searchFilters.panel); }}
                                        onBlur={() => setTimeout(() => setActiveSuggestionField(null), 200)}
                                        className="w-full text-xs p-1.5 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-normal"
                                    />
                                    {activeSuggestionField === 'panel' && suggestions.length > 0 && (
                                        <ul className="absolute z-50 w-[90%] bg-white border border-slate-200 shadow-lg rounded mt-1 max-h-40 overflow-y-auto">
                                            {suggestions.map((s, i) => (
                                                <li key={i} className="px-3 py-1.5 hover:bg-indigo-50 cursor-pointer text-xs font-normal" onMouseDown={() => { setSearchFilters(p => ({ ...p, panel: s })); setActiveSuggestionField(null); }}>{s}</li>
                                            ))}
                                        </ul>
                                    )}
                                </th>
                                <th className="px-4 py-2"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {applySearchFilters(teams).map(team => {
                                const currentAlloc = allocations[team._id] || {};

                                return (
                                    <tr key={team._id} className="hover:bg-slate-50/50">
                                        <td className="px-4 py-3.5 font-bold text-slate-900 border-b border-slate-200/60">{team.teamName}</td>
                                        <td className="px-4 py-3.5 text-sm text-slate-800 border-b border-slate-200/60">{team.teamLeader ? `${team.teamLeader.name}` : '—'}</td>
                                        <td className="px-4 py-3.5 text-sm text-slate-600 border-b border-slate-200/60">{(team.members || []).map(m => m.name).join(', ') || '—'}</td>

                                        <td className="px-4 py-3.5 border-b border-slate-200/60">
                                            <select
                                                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                                value={currentAlloc.guideId}
                                                onChange={(e) => handleAllocationChange(team._id, 'guideId', e.target.value)}
                                            >
                                                <option value="">No Guide</option>
                                                {guides.map(g => (
                                                    <option key={g._id} value={g._id}>{g.name}</option>
                                                ))}
                                            </select>
                                        </td>

                                        <td
                                            className="px-4 py-3.5 border-b border-slate-200/60"
                                            onMouseEnter={(e) => currentAlloc.panelId && handleMouseEnterPanel(e, currentAlloc.panelId, 'review')}
                                            onMouseMove={currentAlloc.panelId ? updateTooltipPosition : undefined}
                                            onMouseLeave={handleMouseLeavePanel}
                                        >
                                            <select
                                                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                                value={currentAlloc.panelId}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    handleAllocationChange(team._id, 'panelId', val);
                                                    handleMouseLeavePanel();
                                                    if (val && !currentAlloc.guideId) {
                                                        alert(`Warning: You are assigning a review panel to team "${team.teamName || team.teamId}", but no guide is assigned to this team.`);
                                                    }
                                                }}
                                            >
                                                <option value="">No Panel</option>
                                                {reviewPanels.filter(p => (p.programme || 'UG').trim().toLowerCase() === (team.programme || 'UG').trim().toLowerCase()).map(p => {
                                                    const coordName = p.coordinator ? p.coordinator.name : 'None';
                                                    const membersList = p.members && p.members.length > 0
                                                        ? p.members.map(m => m.name).join(', ')
                                                        : 'None';
                                                    const nativeTooltip = `Coordinator: ${coordName}\nMembers: ${membersList}`;

                                                    return (
                                                        <option
                                                            key={p._id}
                                                            value={p._id}
                                                            title={nativeTooltip}
                                                        >
                                                            {p.name}
                                                        </option>
                                                    );
                                                })}
                                            </select>
                                        </td>

                                        <td className="px-4 py-3.5 text-center border-b border-slate-200/60">
                                            <div className="flex space-x-3 justify-center items-center h-full">
                                                {hasChanges(team._id) ? (
                                                    <div className="flex items-center space-x-2">
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-yellow-100 text-yellow-800 border border-yellow-200">
                                                            Unsaved
                                                        </span>
                                                        <button
                                                            onClick={() => handleCancel(team._id)}
                                                            className="text-gray-500 hover:text-gray-700 text-xs font-semibold underline"
                                                            title="Revert changes for this team"
                                                        >
                                                            Undo
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-emerald-600 text-xs font-semibold px-3 py-1 flex items-center gap-1 justify-center">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                        Saved
                                                    </span>
                                                )}
                                                <button
                                                    onClick={() => handleRemove(team._id)}
                                                    className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                                                    title="Completely remove and delete team"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Global Tooltip Element */}
            {hoveredPanel && (
                <div
                    className="fixed z-50 w-64 p-3 bg-gray-800 text-white text-xs rounded shadow-xl pointer-events-none transition-all duration-75"
                    style={{
                        top: `${tooltipPos.y}px`,
                        left: `${tooltipPos.x}px`
                    }}
                >
                    <p className="font-bold mb-1 text-indigo-300">{hoveredPanel.name}</p>
                    <p><span className="text-gray-400">Coordinator:</span> {hoveredPanel.coordinator ? hoveredPanel.coordinator.name : 'None'}</p>
                    <p className="mt-1"><span className="text-gray-400">Members:</span> {hoveredPanel.members && hoveredPanel.members.length > 0 ? hoveredPanel.members.map(m => m.name).join(', ') : 'None'}</p>
                </div>
            )}

            {/* Unified Summary & Warning Notification Modal */}
            {warningModalOpen && warningModalSummary && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white p-6 rounded-lg shadow-xl max-w-lg w-full">
                        <h3 className="text-xl font-bold mb-4">{warningModalSummary.title}</h3>
                        <p className="text-gray-700 font-medium mb-4">{warningModalSummary.message}</p>

                        {warningModalSummary.warnings.length > 0 && (
                            <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-4 max-h-60 overflow-y-auto">
                                <div className="flex">
                                    <div className="ml-3">
                                        <h3 className="text-sm font-medium text-yellow-800">Alert Notification</h3>
                                        <div className="mt-2 text-sm text-yellow-700">
                                            <ul className="list-disc pl-5 space-y-1">
                                                {warningModalSummary.warnings.map((w, idx) => (
                                                    <li key={idx} className="font-medium">{w}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="flex justify-end mt-4">
                            <button
                                onClick={() => setWarningModalOpen(false)}
                                className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AllocationsDashboard;
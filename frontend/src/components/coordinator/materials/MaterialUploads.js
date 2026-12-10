import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

// Rejection Modal Sub-component
const RejectionModal = ({ isOpen, onClose, onSubmit }) => {
    const [remarks, setRemarks] = useState('');

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!remarks.trim()) {
            alert('Please provide remarks for rejection.');
            return;
        }
        onSubmit(remarks);
        setRemarks('');
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Reject Submission</h3>
                <p className="text-sm text-gray-500 mb-4">Please provide a reason or constructive remarks for this rejection.</p>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <textarea
                        className="w-full border p-2 rounded text-sm focus:ring-2 focus:ring-red-500 focus:outline-none"
                        rows="3"
                        placeholder="Type rejection remarks here..."
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        required
                    />
                    <div className="flex justify-end space-x-2">
                        <button
                            type="button"
                            onClick={() => { setRemarks(''); onClose(); }}
                            className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded"
                        >
                            Confirm Rejection
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const UploadActionCard = ({ setting, upload, onAction, onDownload }) => {
    const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);

    const handleApprove = () => {
        console.log(`[UploadActionCard] Approve button clicked for uploadId: ${upload?._id}, current status: ${upload?.status}`);
        onAction(upload._id, 'approved', '');
    };

    const handleRejectSubmit = (remarks) => {
        console.log(`[UploadActionCard] Reject confirmed for uploadId: ${upload?._id}, current status: ${upload?.status}, remarks: "${remarks}"`);
        onAction(upload._id, 'rejected', remarks);
        setIsRejectModalOpen(false);
    };

    const isPendingCoordinator = upload && upload.status === 'pending_coordinator';

    const getStatusText = (status) => {
        switch (status) {
            case 'approved': return 'Approved';
            case 'pending_coordinator': return 'Approved by Guide (Pending Coordinator)';
            case 'guide_rejected': return 'Rejected by Guide';
            case 'coordinator_rejected': return 'Rejected by Coordinator';
            case 'pending_guide':
            case 'pending':
            case 'uploaded':
                return 'Awaiting Guide Approval';
            default: return status || 'Uploaded';
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case 'approved': return 'bg-green-100 text-green-800';
            case 'pending_coordinator': return 'bg-indigo-100 text-indigo-800';
            case 'guide_rejected':
            case 'coordinator_rejected': return 'bg-red-100 text-red-800';
            default: return 'bg-yellow-100 text-yellow-800';
        }
    };

    return (
        <div className="bg-white border rounded p-4 shadow-sm flex flex-col justify-between min-h-[160px]">
            <div>
                <div className="font-semibold mb-1 text-gray-800">{setting.name}</div>
                <div className="text-xs text-gray-400 mb-3">
                    Required: {setting.isRequired ? 'Yes' : 'No'} | Types: {Array.isArray(setting.fileType) ? setting.fileType.map(t => `.${t}`).join(', ') : setting.fileType}
                </div>
                
                {upload && upload.status !== 'draft' ? (
                    <div>
                        <div className="text-xs font-semibold mb-3">
                            Status: <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wide ${getStatusStyle(upload.status)}`}>
                                {getStatusText(upload.status)}
                            </span>
                        </div>
                        
                        <div className="mb-3">
                            <button 
                                onClick={() => onDownload(upload)}
                                className="inline-flex items-center text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded transition-colors w-full sm:w-auto justify-center"
                            >
                                <svg className="w-3.5 h-3.5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                                Download Document
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="text-xs text-gray-400 italic my-4">
                        Not uploaded yet
                    </div>
                )}
            </div>

            {isPendingCoordinator && (
                <div className="flex space-x-2 mt-2 pt-2 border-t border-gray-50">
                    <button 
                        onClick={handleApprove}
                        className="text-xs bg-green-600 hover:bg-green-700 text-white font-medium px-2 py-1.5 rounded w-1/2 transition-colors"
                    >
                        Approve
                    </button>
                    <button 
                        onClick={() => setIsRejectModalOpen(true)}
                        className="text-xs bg-red-600 hover:bg-red-700 text-white font-medium px-2 py-1.5 rounded w-1/2 transition-colors"
                    >
                        Reject
                    </button>
                </div>
            )}

            {upload && (upload.status === 'pending_guide' || upload.status === 'pending' || upload.status === 'uploaded') && (
                <div className="text-[11px] text-yellow-700 bg-yellow-50 rounded p-1.5 text-center font-medium mt-2">
                    ⏳ Awaiting Guide Approval. (Not approved by guide yet)
                </div>
            )}

            {upload && upload.status === 'guide_rejected' && (
                <div className="text-[11px] text-red-600 bg-red-50 rounded p-1.5 text-center font-medium mt-2">
                    ✕ Rejected by Guide. Awaiting student re-submission.
                    {upload.remarks && <div className="text-[10px] text-gray-500 font-normal mt-1 italic">Reason: "{upload.remarks}"</div>}
                </div>
            )}

            {upload && upload.status === 'approved' && (
                <div className="text-[11px] text-green-600 bg-green-50 rounded p-1.5 text-center font-medium mt-2">
                    ✓ Approved by you. No further actions needed.
                </div>
            )}

            {upload && (upload.status === 'coordinator_rejected' || upload.status === 'rejected') && (
                <div className="text-[11px] text-red-600 bg-red-50 rounded p-1.5 text-center font-medium mt-2">
                    ✕ Rejected by you. Awaiting student re-submission & guide approval.
                    {upload.remarks && <div className="text-[10px] text-gray-500 font-normal mt-1 italic">Reason: "{upload.remarks}"</div>}
                </div>
            )}

            <RejectionModal 
                isOpen={isRejectModalOpen}
                onClose={() => setIsRejectModalOpen(false)}
                onSubmit={handleRejectSubmit}
            />
        </div>
    );
};

const normalizeProgKey = (prog) => {
    const clean = (prog || 'UG').toString().trim().toLowerCase();
    if (clean === 'ug' || clean === 'b.e computer science and engineering') {
        return 'b.e. cse';
    }
    return clean;
};

// Main MaterialUploads Component matching Layout Variant 2 UI exactly
const MaterialUploads = () => {
    const [teams, setTeams] = useState([]);
    const [settings, setSettings] = useState([]);
    const [uploads, setUploads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState('all'); // 'all' | 'uploaded' | 'not_uploaded'

    const activePanelId = localStorage.getItem('selectedPanelId') || '';
    const activePanelName = localStorage.getItem('selectedPanelName') || teams[0]?.panel?.name || '';

    useEffect(() => {
        fetchData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const fetchData = async () => {
        try {
            const token = localStorage.getItem('token');
            const rawUser = localStorage.getItem('user');
            let userProgramme = 'UG';
            let userRole = '';

            if (rawUser) {
                try {
                    const storedUser = JSON.parse(rawUser);
                    userProgramme = storedUser.programme || storedUser.user?.programme || 'UG';
                    userRole = storedUser.role || storedUser.user?.role || '';
                } catch (_) {}
            }

            const url = activePanelId
                ? `${SERVER_API_KEY}/api/materials/review/teams?panelId=${encodeURIComponent(activePanelId)}`
                : `${SERVER_API_KEY}/api/materials/review/teams`;

            const res = await axios.get(url, {
                headers: { 
                    Authorization: `Bearer ${token}`,
                    programme: userProgramme,
                    role: userRole
                }
            });
            let fetchedTeams = res.data.teams || [];
            if (activePanelId) {
                fetchedTeams = fetchedTeams.filter(t => {
                    const tPanelId = (t.panel?._id || t.panel || '').toString();
                    return !tPanelId || tPanelId === activePanelId;
                });
            }
            setTeams(fetchedTeams);
            setSettings(res.data.settings || []);
            setUploads(res.data.uploads || []);
        } catch (error) {
            console.error('Error fetching material uploads', error);
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async (uploadId, status, remarks = '') => {
        console.log(`[MaterialUploads] handleAction called -> uploadId: ${uploadId}, targetStatus: ${status}, remarks: "${remarks}"`);
        try {
            const token = localStorage.getItem('token');
            const rawUser = localStorage.getItem('user');
            let userRole = 'coordinator';
            let userProgramme = 'UG';
            if (rawUser) {
                try {
                    const storedUser = JSON.parse(rawUser);
                    userRole = storedUser.role || storedUser.user?.role || 'coordinator';
                    userProgramme = storedUser.programme || storedUser.user?.programme || 'UG';
                } catch (_) {}
            }

            console.log(`[MaterialUploads] Sending PUT request to update upload ${uploadId} -> headers: role="${userRole}", programme="${userProgramme}"`);
            const res = await axios.put(`${SERVER_API_KEY}/api/materials/review/${uploadId}/status`, {
                status,
                remarks
            }, {
                headers: { 
                    Authorization: `Bearer ${token}`,
                    role: userRole,
                    'X-Selected-Role': userRole,
                    programme: userProgramme
                }
            });

            console.log(`[MaterialUploads] Successfully updated upload status on server -> New status: ${res.data?.status}`, res.data);
            setUploads(prev => prev.map(u => u._id === uploadId ? res.data : u));
        } catch (error) {
            console.error('[MaterialUploads] Error updating status:', error.response?.data || error.message, error);
            alert(`Error updating status: ${error.response?.data?.message || error.message}`);
        }
    };

    const handleDownload = async (upload) => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${SERVER_API_KEY}/api/materials/download/${upload._id}`, {
                headers: { Authorization: `Bearer ${token}` },
                responseType: 'blob'
            });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', upload.fileName);
            document.body.appendChild(link);
            link.click();

            link.parentNode.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Error downloading file:', error);
            alert('Failed to download file. It may have been removed from the server.');
        }
    };

    // Fast indexed O(1) tracking array mapping logic
    const uploadMap = useMemo(() => {
        const map = {};
        uploads.forEach(u => {
            if (u.team?._id && u.materialSetting?._id) {
                map[`${u.team._id}_${u.materialSetting._id}`] = u;
            }
        });
        return map;
    }, [uploads]);

    // Match settings strictly by programme AND panel (so Panel 2 requirements never show for Panel 1)
    const getSettingsForTeam = (team) => {
        const teamProg = normalizeProgKey(team.programme || 'UG');
        const teamPanelId = (team.panel?._id || team.panel || activePanelId || '').toString();
        return settings.filter(s => {
            if (normalizeProgKey(s.programme) !== teamProg) return false;
            if (!s.panel) return true; // legacy setting without panel
            const settingPanelId = (s.panel?._id || s.panel).toString();
            return teamPanelId ? settingPanelId === teamPanelId : false;
        });
    };

    // Filter teams based on selected filter layout options
    const filteredTeams = useMemo(() => {
        return teams.filter(team => {
            const teamSettings = getSettingsForTeam(team);
            const hasAnyUpload = teamSettings.some(setting => !!uploadMap[`${team._id}_${setting._id}`]);

            if (filterType === 'uploaded') return hasAnyUpload;
            if (filterType === 'not_uploaded') return !hasAnyUpload;
            return true;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [teams, settings, uploadMap, filterType, activePanelId]);

    if (loading) return <div className="bg-white p-6 rounded-lg shadow mb-6 mx-4 mt-4 text-center font-medium text-gray-500">Loading...</div>;

    return (
        <div className="bg-white p-6 rounded-lg shadow mb-6 mx-4 mt-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-gray-100 pb-4 mb-5">
                <div>
                    <h2 className="text-xl font-semibold text-gray-800">Team Document Uploads Review</h2>
                    <p className="text-xs text-gray-500 mt-0.5">Manage and audit team artifact requirements for your active panel.</p>
                </div>
                
                {/* Unified Selection Filter UI Element */}
                <div className="mt-4 sm:mt-0 flex items-center space-x-2">
                    <label htmlFor="uploadFilter" className="text-xs font-medium text-gray-600">Filter Status:</label>
                    <select
                        id="uploadFilter"
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value)}
                        className="text-xs border rounded p-1.5 bg-gray-50 text-gray-700 font-medium focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    >
                        <option value="all">All Assigned Teams ({teams.length})</option>
                        <option value="uploaded">Has Uploads</option>
                        <option value="not_uploaded">No Uploads Yet</option>
                    </select>
                </div>
            </div>

            {activePanelName && (
                <div className="mb-5 text-sm text-indigo-700 bg-indigo-50 border border-indigo-100 px-3 py-2 rounded">
                    🏛️ Team uploads for panel: <strong>{activePanelName}</strong>
                </div>
            )}

            {filteredTeams.length === 0 ? (
                <p className="text-sm text-gray-500 italic p-4 bg-gray-50 rounded text-center">
                    No teams found matching the selected filter layout.
                </p>
            ) : (
                <div className="space-y-6">
                    {filteredTeams.map(team => {
                        const filteredSettings = getSettingsForTeam(team);

                        return (
                            <div key={team._id} className="border border-indigo-100 p-4 rounded bg-gray-50 shadow-sm">
                                <h4 className="text-lg font-medium text-indigo-700 mb-4 flex items-center">
                                    <span className="bg-indigo-100 text-indigo-800 text-xs px-2 py-1 rounded mr-2">TEAM</span>
                                    {team.teamName || 'Unnamed Team'}
                                </h4>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                    {filteredSettings.map(setting => {
                                        const upload = uploadMap[`${team._id}_${setting._id}`];

                                        return (
                                            <UploadActionCard 
                                                key={setting._id}
                                                setting={setting}
                                                upload={upload}
                                                onAction={handleAction}
                                                onDownload={handleDownload}
                                            />
                                        );
                                    })}
                                    {filteredSettings.length === 0 && (
                                        <div className="text-gray-500 italic text-sm p-4 col-span-3">
                                            No materials configured for this panel.
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default MaterialUploads;
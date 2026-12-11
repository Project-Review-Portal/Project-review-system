import React, { useState, useEffect } from 'react';
import axios from 'axios';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

// All supported file type options
const FILE_TYPE_OPTIONS = [
    { value: 'any',  label: 'Any file format (*)' },
    { value: 'pdf',  label: 'PDF (.pdf)' },
    { value: 'doc',  label: 'Word Document (.doc)' },
    { value: 'docx', label: 'Word Document (.docx)' },
    { value: 'ppt',  label: 'PowerPoint (.ppt)' },
    { value: 'pptx', label: 'PowerPoint (.pptx)' },
    { value: 'txt',  label: 'Plain Text (.txt)' },
    { value: 'xls',  label: 'Excel (.xls)' },
    { value: 'xlsx', label: 'Excel (.xlsx)' },
    { value: 'zip',  label: 'ZIP Archive (.zip)' },
    { value: 'jpg',  label: 'JPEG Image (.jpg)' },
    { value: 'png',  label: 'PNG Image (.png)' },
    { value: 'csv',  label: 'CSV file (.csv)' },
];

const MaterialSettings = () => {
    const [panels, setPanels] = useState([]);
    const [selectedPanelId, setSelectedPanelId] = useState('');
    const [components, setComponents] = useState([]);
    const [settings, setSettings] = useState([]);
    const [loading, setLoading] = useState(true);

    // Requirement editing state
    const [editingId, setEditingId] = useState(null);
    const [editData, setEditData] = useState({ name: '', fileType: ['pdf'], isRequired: true, componentId: '' });

    // Component creation / editing state
    const [addingComponent, setAddingComponent] = useState(false);
    const [newComponentName, setNewComponentName] = useState('');
    const [editingComponentId, setEditingComponentId] = useState(null);
    const [editComponentName, setEditComponentName] = useState('');

    // Centralized access control
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    const isReadOnly = storedUser.role === 'assistant coordinator';

    // Helper to get auth config with programme header
    const getRequestConfig = () => {
        const token = localStorage.getItem('token');
        const rawUser = localStorage.getItem('user');
        let userProgramme = 'UG';
        if (rawUser) {
            try {
                const parsedUser = JSON.parse(rawUser);
                userProgramme = parsedUser.programme || parsedUser.user?.programme || 'UG';
            } catch (_) {}
        }
        return {
            headers: {
                Authorization: `Bearer ${token}`,
                'programme': userProgramme
            }
        };
    };

    // Fetch panels coordinated by this user and resolve the active panel from the side menu
    const fetchPanels = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${SERVER_API_KEY}/api/panels/coordinator/panel-status`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.hasPanel) {
                const panelList = (Array.isArray(res.data.panels) ? res.data.panels : [res.data.panel]).filter(Boolean);
                setPanels(panelList);
                const activeStoredPanelId = localStorage.getItem('selectedPanelId');
                const matchedPanel = panelList.find(p => p._id === activeStoredPanelId);
                const activePanel = matchedPanel || res.data.panel || panelList[0];
                if (activePanel) {
                    setSelectedPanelId(activePanel._id);
                    if (!activeStoredPanelId || activeStoredPanelId !== activePanel._id) {
                        localStorage.setItem('selectedPanelId', activePanel._id);
                        localStorage.setItem('selectedPanelName', activePanel.name);
                    }
                } else {
                    setLoading(false);
                }
            } else {
                setLoading(false);
            }
        } catch (error) {
            console.error('Error fetching panels', error);
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPanels();
    }, []);

    useEffect(() => {
        if (selectedPanelId !== undefined && selectedPanelId !== '') {
            fetchAllMaterialData(selectedPanelId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPanelId]);

    const fetchAllMaterialData = async (panelId) => {
        setLoading(true);
        try {
            const config = getRequestConfig();
            const qs = panelId ? `?panelId=${panelId}` : '';
            const [compRes, settRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/materials/components${qs}`, config),
                axios.get(`${SERVER_API_KEY}/api/materials/settings${qs}`, config)
            ]);
            setComponents(compRes.data || []);
            setSettings(settRes.data || []);
        } catch (error) {
            console.error('Error fetching material settings/components', error);
        } finally {
            setLoading(false);
        }
    };

    // ── Component CRUD Handlers ──────────────────────────────────────────────
    const handleStartAddComponent = () => {
        if (isReadOnly) return;
        setAddingComponent(true);
        setNewComponentName('');
    };

    const handleCreateComponent = async (e) => {
        if (e) e.preventDefault();
        if (isReadOnly) return;
        if (!newComponentName.trim()) {
            alert('Please enter a component name.');
            return;
        }
        try {
            const config = getRequestConfig();
            const res = await axios.post(`${SERVER_API_KEY}/api/materials/components`, {
                name: newComponentName.trim(),
                panelId: selectedPanelId || undefined
            }, config);
            setComponents(prev => [...prev, res.data]);
            setAddingComponent(false);
            setNewComponentName('');
        } catch (error) {
            console.error('Error creating component', error);
            alert(error.response?.data?.message || 'Error creating component');
        }
    };

    const handleStartEditComponent = (comp) => {
        if (isReadOnly) return;
        setEditingComponentId(comp._id);
        setEditComponentName(comp.name);
    };

    const handleSaveComponent = async (compId) => {
        if (isReadOnly) return;
        if (!editComponentName.trim()) {
            alert('Please enter a component name.');
            return;
        }
        try {
            const config = getRequestConfig();
            const res = await axios.put(`${SERVER_API_KEY}/api/materials/components/${compId}`, {
                name: editComponentName.trim()
            }, config);
            setComponents(prev => prev.map(c => c._id === compId ? res.data : c));
            setSettings(prev => prev.map(s => {
                const sCompId = s.component?._id || s.component;
                if (sCompId === compId) {
                    return { ...s, component: { _id: compId, name: res.data.name } };
                }
                return s;
            }));
            setEditingComponentId(null);
            setEditComponentName('');
        } catch (error) {
            console.error('Error updating component', error);
            alert(error.response?.data?.message || 'Error updating component');
        }
    };

    const handleDeleteComponent = async (compId) => {
        if (isReadOnly) return;
        if (!window.confirm('Are you sure you want to delete this component? All requirements and student uploads inside it will also be removed.')) return;
        try {
            await axios.delete(`${SERVER_API_KEY}/api/materials/components/${compId}`, getRequestConfig());
            setComponents(prev => prev.filter(c => c._id !== compId));
            setSettings(prev => prev.filter(s => (s.component?._id || s.component) !== compId));
            if (editingId === 'new' && editData.componentId === compId) {
                setEditingId(null);
            }
        } catch (error) {
            console.error('Error deleting component', error);
            alert(error.response?.data?.message || 'Error deleting component');
        }
    };

    // ── Requirement CRUD Handlers ────────────────────────────────────────────
    const handleAddRow = (targetComponentId = '') => {
        if (isReadOnly) return;
        if (components.length === 0) {
            alert('Please add a component first before adding requirements.');
            return;
        }
        const resolvedCompId = targetComponentId || components[0]._id;
        setSettings(prev => [
            ...prev.filter(s => s._id !== 'new'),
            { _id: 'new', name: '', fileType: ['pdf'], isRequired: true, component: { _id: resolvedCompId } }
        ]);
        setEditingId('new');
        setEditData({ name: '', fileType: ['pdf'], isRequired: true, componentId: resolvedCompId });
    };

    const handleEdit = (setting) => {
        if (isReadOnly) return;
        const compId = setting.component?._id || setting.component || (components[0]?._id || '');
        setEditingId(setting._id);
        setEditData({
            name: setting.name,
            fileType: Array.isArray(setting.fileType) ? [...setting.fileType] : [setting.fileType || 'pdf'],
            isRequired: setting.isRequired,
            componentId: compId
        });
    };

    const handleCancel = () => {
        if (editingId === 'new') {
            setSettings(settings.filter(s => s._id !== 'new'));
        }
        setEditingId(null);
    };

    // Toggle a file type in the multi-select array
    const toggleFileType = (value) => {
        setEditData(prev => {
            const current = prev.fileType || [];
            if (current.includes(value)) {
                return { ...prev, fileType: current.filter(t => t !== value) };
            } else {
                return { ...prev, fileType: [...current, value] };
            }
        });
    };

    const handleSave = async (id) => {
        if (isReadOnly) return;
        if (!editData.name.trim()) {
            alert('Please enter a name for this requirement.');
            return;
        }
        if (!editData.fileType || editData.fileType.length === 0) {
            alert('Please select at least one file type.');
            return;
        }
        if (components.length > 0 && !editData.componentId) {
            alert('Please select a component for this requirement.');
            return;
        }
        try {
            const config = getRequestConfig();
            const payload = {
                name: editData.name.trim(),
                fileType: editData.fileType,
                isRequired: editData.isRequired,
                componentId: editData.componentId || null,
                panelId: selectedPanelId || undefined
            };
            if (id === 'new') {
                const res = await axios.post(`${SERVER_API_KEY}/api/materials/settings`, payload, config);
                setSettings(settings.map(s => s._id === 'new' ? res.data : s));
            } else {
                const res = await axios.put(`${SERVER_API_KEY}/api/materials/settings/${id}`, payload, config);
                setSettings(settings.map(s => s._id === id ? res.data : s));
            }
            setEditingId(null);
        } catch (error) {
            console.error('Error saving setting', error);
            alert('Error saving setting');
        }
    };

    const handleDelete = async (id) => {
        if (isReadOnly) return;
        if (!window.confirm('Are you sure you want to delete this requirement? All related student uploads will be removed.')) return;
        try {
            await axios.delete(`${SERVER_API_KEY}/api/materials/settings/${id}`, getRequestConfig());
            setSettings(settings.filter(s => s._id !== id));
        } catch (error) {
            console.error('Error deleting setting', error);
            alert('Error deleting setting');
        }
    };

    if (loading) {
        return <div className="p-6 text-gray-500 text-sm">Loading...</div>;
    }

    const activePanel = panels.find(p => p._id === selectedPanelId) || panels[0] || null;
    const activePanelName = activePanel?.name || localStorage.getItem('selectedPanelName') || '';

    // Group settings by componentId (plus uncategorized legacy items if any)
    const componentIds = new Set(components.map(c => c._id));
    const uncategorizedSettings = settings.filter(s => {
        const compId = s.component?._id || s.component;
        return !compId || !componentIds.has(compId);
    });

    const renderRequirementsTable = (items) => (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                    <tr>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-1/4">Document Name</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-1/2">Allowed File Types</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-1/8">Required</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-1/8">Actions</th>
                    </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                    {items.map((setting) => (
                        <tr key={setting._id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-5 py-4 align-top space-y-2">
                                {editingId === setting._id ? (
                                    <>
                                        <input
                                            type="text"
                                            value={editData.name}
                                            onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                                            placeholder="e.g. Project Report"
                                            className="border rounded-md px-2 py-1 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none w-full"
                                        />
                                        {components.length > 0 && setting._id !== 'new' && !(setting.component?._id || setting.component) && (
                                            <div>
                                                <label className="block text-[11px] font-semibold text-gray-500 uppercase mb-1">Component</label>
                                                <select
                                                    value={editData.componentId}
                                                    onChange={(e) => setEditData({ ...editData, componentId: e.target.value })}
                                                    className="border rounded-md px-2 py-1 text-xs focus:ring-2 focus:ring-indigo-400 focus:outline-none w-full bg-white"
                                                >
                                                    {components.map(c => (
                                                        <option key={c._id} value={c._id}>{c.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <span className="font-medium text-gray-800">{setting.name}</span>
                                )}
                            </td>
                            <td className="px-5 py-4 align-top">
                                {editingId === setting._id ? (
                                    <div className="grid grid-cols-2 gap-2 max-w-md bg-gray-50 p-3 rounded-md border border-gray-200">
                                        {FILE_TYPE_OPTIONS.map((option) => {
                                            const isChecked = editData.fileType.includes(option.value);
                                            return (
                                                <label
                                                    key={option.value}
                                                    className={`flex items-center space-x-2 p-1.5 rounded border text-xs cursor-pointer transition-colors ${
                                                        isChecked
                                                            ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-medium'
                                                            : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'
                                                    }`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => toggleFileType(option.value)}
                                                        className="h-3.5 w-3.5 text-indigo-600 rounded border-gray-300 focus:ring-indigo-400"
                                                    />
                                                    <span>{option.label}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="flex flex-wrap gap-1">
                                        {(Array.isArray(setting.fileType) ? setting.fileType : [setting.fileType || 'pdf']).map(t => (
                                            <span key={t} className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-full border border-indigo-100">
                                                {t === 'any' ? 'Any format (*)' : `.${t}`}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </td>
                            <td className="px-5 py-4 align-top">
                                {editingId === setting._id ? (
                                    <label className="flex items-center gap-2 cursor-pointer mt-1">
                                        <input
                                            type="checkbox"
                                            checked={editData.isRequired}
                                            onChange={(e) => setEditData({ ...editData, isRequired: e.target.checked })}
                                            className="h-4 w-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-400"
                                        />
                                        <span className="text-xs text-gray-600">Required</span>
                                    </label>
                                ) : (
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${setting.isRequired ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                                        {setting.isRequired ? 'Yes' : 'No'}
                                    </span>
                                )}
                            </td>
                            <td className="px-5 py-4 align-top">
                                {editingId === setting._id ? (
                                    <div className="flex flex-col space-y-2 sm:flex-row sm:space-y-0 sm:space-x-2">
                                        <button
                                            onClick={() => handleSave(setting._id)}
                                            className="text-xs bg-green-600 hover:bg-green-700 text-white font-medium px-3 py-1.5 rounded transition-colors"
                                        >
                                            Save
                                        </button>
                                        <button
                                            onClick={handleCancel}
                                            className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium px-3 py-1.5 rounded transition-colors"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex space-x-2">
                                        <button
                                            onClick={() => handleEdit(setting)}
                                            disabled={isReadOnly}
                                            className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium px-3 py-1.5 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Edit
                                        </button>
                                        <button
                                            onClick={() => handleDelete(setting._id)}
                                            disabled={isReadOnly}
                                            className="text-xs bg-red-50 hover:bg-red-100 text-red-600 font-medium px-3 py-1.5 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                )}
                            </td>
                        </tr>
                    ))}
                    {items.length === 0 && (
                        <tr>
                            <td colSpan="4" className="px-5 py-6 text-center text-gray-400 italic text-sm">
                                No requirements added to this component yet. You can add requirements now or later.
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );

    return (
        <div className="bg-white p-6 rounded-lg shadow mb-6">
            <h2 className="text-xl font-semibold mb-1">Material Request Settings</h2>

            {isReadOnly && (
                <div className="mb-4 p-3 bg-yellow-100 text-yellow-800 border border-yellow-200 rounded font-medium text-sm text-center">
                    You are viewing this page in Read-Only Mode as an Assistant Coordinator.
                </div>
            )}

            <p className="mb-4 text-gray-500 text-sm">
                Organize required documents into modular components (e.g., Assignment 1, Assignment 2) and add any number of requirements inside each component.
            </p>

            {/* Active Panel Indicator */}
            {activePanelName && (
                <div className="mb-4 text-sm text-indigo-700 bg-indigo-50 border border-indigo-100 px-3 py-2 rounded">
                    Settings for panel: <strong>{activePanelName}</strong>
                </div>
            )}

            {/* Inline Add Component Form */}
            {addingComponent && (
                <form onSubmit={handleCreateComponent} className="mb-5 p-4 rounded-lg border border-indigo-200 bg-indigo-50/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="flex-1">
                        <label className="block text-xs font-semibold text-indigo-900 uppercase tracking-wider mb-1">
                            New Component Name
                        </label>
                        <input
                            type="text"
                            value={newComponentName}
                            onChange={(e) => setNewComponentName(e.target.value)}
                            placeholder="e.g. Assignment 1, Phase 1 Report..."
                            autoFocus
                            className="border border-indigo-200 rounded-md px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-indigo-400 focus:outline-none w-full"
                        />
                    </div>
                    <div className="flex items-center gap-2 sm:pt-5">
                        <button
                            type="submit"
                            className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded-md transition-colors"
                        >
                            Save Component
                        </button>
                        <button
                            type="button"
                            onClick={() => { setAddingComponent(false); setNewComponentName(''); }}
                            className="text-xs bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 font-medium px-3 py-2 rounded-md transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            )}

            {/* Component List */}
            {components.length === 0 && uncategorizedSettings.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500 text-sm mb-4">
                    No components created yet. Click <strong>&quot;+ Add Component&quot;</strong> to create a component first, then add requirements inside it.
                </div>
            ) : (
                <div className="space-y-6">
                    {components.map((comp) => {
                        const compItems = settings.filter(s => {
                            const compId = s._id === 'new'
                                ? editData.componentId
                                : (s.component?._id || s.component);
                            return compId === comp._id;
                        });
                        const reqCount = compItems.filter(s => s._id !== 'new').length;

                        return (
                            <div key={comp._id} className="rounded-lg border border-gray-200 overflow-hidden shadow-xs">
                                <div className="bg-slate-50 px-5 py-3.5 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    {editingComponentId === comp._id ? (
                                        <div className="flex items-center gap-2 flex-1">
                                            <input
                                                type="text"
                                                value={editComponentName}
                                                onChange={(e) => setEditComponentName(e.target.value)}
                                                className="border rounded-md px-2.5 py-1 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none w-full max-w-xs bg-white"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => handleSaveComponent(comp._id)}
                                                className="text-xs bg-green-600 hover:bg-green-700 text-white font-medium px-3 py-1.5 rounded"
                                            >
                                                Save
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingComponentId(null)}
                                                className="text-xs bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium px-3 py-1.5 rounded"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2.5 flex-wrap">
                                            <h3 className="text-base font-bold text-gray-800">{comp.name}</h3>
                                            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700">
                                                {reqCount} {reqCount === 1 ? 'requirement' : 'requirements'}
                                            </span>
                                        </div>
                                    )}

                                    {editingComponentId !== comp._id && (
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => handleAddRow(comp._id)}
                                                disabled={editingId === 'new' || isReadOnly}
                                                className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                                            >
                                                + Add Requirement
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleStartEditComponent(comp)}
                                                disabled={isReadOnly}
                                                className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium px-3 py-1.5 rounded transition-colors disabled:opacity-50"
                                            >
                                                Rename
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteComponent(comp._id)}
                                                disabled={isReadOnly}
                                                className="text-xs bg-red-50 hover:bg-red-100 text-red-600 font-medium px-3 py-1.5 rounded transition-colors disabled:opacity-50"
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {renderRequirementsTable(compItems)}
                            </div>
                        );
                    })}

                    {uncategorizedSettings.length > 0 && (
                        <div className="rounded-lg border border-gray-200 overflow-hidden">
                            <div className="bg-amber-50 px-5 py-3 border-b border-amber-200 flex items-center justify-between">
                                <h3 className="text-sm font-bold text-amber-900">Uncategorized Requirements</h3>
                                <span className="text-xs text-amber-700">Edit a requirement to assign it to a component</span>
                            </div>
                            {renderRequirementsTable(uncategorizedSettings)}
                        </div>
                    )}
                </div>
            )}

            {/* Add Component action button */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                    id="add-material-component"
                    type="button"
                    onClick={handleStartAddComponent}
                    disabled={addingComponent || isReadOnly}
                    className="bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-900 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                >
                    + Add Component
                </button>
            </div>
        </div>
    );
};

export default MaterialSettings;

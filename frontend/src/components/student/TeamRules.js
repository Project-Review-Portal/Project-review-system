import React, { useState, useEffect } from 'react';
import axios from 'axios';

const SERVER_API_KEY= process.env.REACT_APP_SERVER_API_KEY ||"http://localhost:3626";

const TeamRules = () => {
    const [maxTeamSize, setMaxTeamSize] = useState(4); // Default, will be updated
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [teamFormationOpen, setTeamFormationOpen] = useState(true);
    const [guideSelectionStart, setGuideSelectionStart] = useState(null);
    const [guideSelectionEnd, setGuideSelectionEnd] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const token = localStorage.getItem('token');
                if (!token) {
                    setError('Authentication token not found');
                    setLoading(false);
                    return;
                }
                // Fetch max team size and team formation open status
                const configRes = await axios.get(`${SERVER_API_KEY}/api/teams/config/public`);
                if (configRes.data && configRes.data.maxTeamSize) {
                    setMaxTeamSize(configRes.data.maxTeamSize);
                }
                if (configRes.data && typeof configRes.data.teamFormationOpen !== 'undefined') {
                    setTeamFormationOpen(configRes.data.teamFormationOpen);
                }
                // Fetch guide selection dates
                const guideDatesRes = await axios.get(`${SERVER_API_KEY}/api/guide/selection-dates`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (guideDatesRes.data) {
                    setGuideSelectionStart(guideDatesRes.data.startDate);
                    setGuideSelectionEnd(guideDatesRes.data.endDate);
                }
            } catch (err) {
                console.error('Error fetching rules/config:', err);
                setError(err.response?.data?.message || 'Error fetching team rules');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    if (loading) {
        return <div>Loading rules...</div>;
    }

    if (error) {
        return <div className="text-red-600">{error}</div>;
    }

    return (
        <div className="max-w-5xl mx-auto space-y-5 pb-12">
            <div className="au-card-accent p-6 sm:p-8">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-400 block mb-1">
                    Academic Guidelines
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-4">
                    Team Formation Rules
                </h1>
                <div className="space-y-4">
                    <p className="text-sm text-slate-400">
                        Welcome to the Team Formation portal. Review the guidelines below before forming your group:
                    </p>
                    <ul className="list-disc list-inside space-y-2 text-sm text-slate-300">
                        <li>Maximum number of students per team is configured by administration (Current: <strong className="font-mono text-blue-300">{maxTeamSize}</strong>).</li>
                        <li>You can only form a team once. Team members cannot be changed after locking.</li>
                        <li>Each team must designate a team leader who submits guide preferences.</li>
                        <li>Team formation requires formal guide and administrative approval.</li>
                        <li>Each student may belong to at most one team per academic session.</li>
                        <li>Team formation and guide selection are restricted to their scheduled dates.</li>
                        <li>Submit final reports and attend all reviews as required by the rubric.</li>
                    </ul>
                    <div className="mt-6 p-4 rounded-xl bg-blue-500/15 border border-blue-500/35 space-y-2 text-xs sm:text-sm text-blue-200">
                        <div>
                            <strong className="text-white">Team Formation:</strong> {teamFormationOpen ? 'Open' : 'Closed'}
                        </div>
                        <div>
                            <strong className="text-white">Guide Selection:</strong> {guideSelectionStart ? (
                                <>
                                    Starts on <span className="font-semibold font-mono">{new Date(guideSelectionStart).toLocaleString()}</span>
                                    {guideSelectionEnd && (
                                        <> &ndash; Ends on <span className="font-semibold font-mono">{new Date(guideSelectionEnd).toLocaleString()}</span></>
                                    )}
                                </>
                            ) : 'Dates not set'}
                        </div>
                        <p className="pt-1 opacity-90">
                            Ensure you have reviewed all guidelines before proceeding with team formation and guide selection.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TeamRules; 
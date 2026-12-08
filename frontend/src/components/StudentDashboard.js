import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './Navbar';
import TeamFormation from './student/TeamFormation';
import MyTeam from './student/MyTeam';
import GuideRequestManagement from './student/GuideRequestManagement';
import MyPanel from './student/MyPanel';
import FinalReport from './student/FinalReport';
import StudentReviewSchedule from './student/StudentReviewSchedule';
import TeamRules from './student/TeamRules';
import GuideMe from './GuideMe';
import CoordinatorInstructions from './student/CoordinatorInstructions';
import { useSidebar } from '../context/SidebarContext';

const StudentDashboard = () => {
    const user = JSON.parse(localStorage.getItem('user'));
    const { isSidebarOpen, sidebarWidth, isDesktop, isResizing } = useSidebar();

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/';
    };

    const mainStyle = {
        paddingLeft: isDesktop && isSidebarOpen ? `${sidebarWidth}px` : '0px',
        transition: isResizing ? 'none' : 'padding-left 240ms cubic-bezier(0.16, 1, 0.3, 1)'
    };

    return (
        <div className="min-h-screen bg-[#0b1120]">
            <Navbar user={user} onLogout={handleLogout} />
            <main style={mainStyle} className="min-h-[calc(100vh-4rem)]">
                <div className="p-4 sm:p-6 lg:p-8">
                    <Routes>
                        <Route index element={<TeamRules />} />
                        <Route path="team" element={<TeamFormation />} />
                        <Route path="my-team" element={<MyTeam />} />
                        <Route path="guide-requests" element={<GuideRequestManagement />} />
                        <Route path="my-panel" element={<MyPanel />} />
                        <Route path="review-schedules" element={<StudentReviewSchedule />} />
                        <Route path="final-report" element={<FinalReport />} />
                        <Route path="guide-me" element={<GuideMe userRole="student" />} />
                        <Route path="coordinator-instructions" element={<CoordinatorInstructions />} />
                    </Routes>
                </div>
            </main>
        </div>
    );
};

export default StudentDashboard;

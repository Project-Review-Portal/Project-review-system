// Central registry of Admin-only page FAQs and setup workflow

export const ADMIN_WORKFLOW_STEPS = [
    {
        q: 'Step 1: Create or Select an Academic Session',
        a: 'Start on All Sessions. Create the academic term (Odd/Even semester) and mark one session as Current (and optionally one as Advanced).',
        example: 'e.g. "July 2026 - October 2026" (Odd Semester, Current)'
    },
    {
        q: 'Step 2: Add Faculty & Designation Limits',
        a: 'Go to Global Settings > Faculty & Designation Limits to upload or manually add internal/external faculty and set UG/PG supervision quotas.',
        example: 'e.g. Professor: UG Limit = 5, PG Limit = 4'
    },
    {
        q: 'Step 3: Configure Programs Offered',
        a: 'Under Global Settings > Programs Offered, add the degree programmes for the session or import them from a previous session.',
        example: 'e.g. "B.E. CSE", "M.E. Big Data"'
    },
    {
        q: 'Step 4: Upload Students per Programme',
        a: 'Open a Programme from Session Programmes and go to Student Registration to upload students via CSV or add them manually.',
        example: 'e.g. regno: 2024CS001, name: Alice, email_id: alice@univ.edu'
    },
    {
        q: 'Step 5: Configure Programme Settings',
        a: 'In Programme Settings, set Max Team Size, Guide Selection dates, and Reviews/Viva settings (including Review 0 Required).',
        example: 'e.g. Max Team Size = 3, Reviews = 3, Review 0 = Enabled'
    },
    {
        q: 'Step 6: Approve Teams, Guides & Form Review Panels',
        a: 'In Allocations, approve teams and guide requests. In Review Panels, create panels with members, 1 Coordinator, and optional Assistant Coordinators, then assign teams.',
        example: 'e.g. M.E. Big Data Panel 1 -> Coordinator: Dr. John'
    },
    {
        q: 'Step 7: Monitor Schedules, Attendance & Marks',
        a: 'Use Review Schedules and Attendance & Marks to track coordinator slots, attendance percentages, and equal-weightage average marks.',
        example: 'e.g. Filter students with Attendance < 75%'
    }
];

export const getHelpForLocation = (pathname, search = '') => {
    const params = new URLSearchParams(search);

    // 1. Admin Home / All Sessions
    if (pathname === '/admin-dashboard' || pathname === '/admin-dashboard/') {
        return {
            pageTitle: 'Academic Sessions',
            pageSummary: 'Manage academic terms and choose which session to configure.',
            faqs: [
                {
                    q: 'How do I create a new academic session?',
                    a: 'Click "+ Add Session", pick the start/end month and year, select Odd or Even semester, and save.',
                    example: 'e.g. Start: July 2026, End: October 2026, Type: Odd Semester'
                },
                {
                    q: 'What do Current, Advanced, and Read-Only badges mean?',
                    a: 'Current is the active term for all users. Advanced is the upcoming term (also editable). Older terms automatically become Read-Only for non-admins.',
                    example: 'e.g. Mark "July 2026 - October 2026" as Current before students log in.'
                },
                {
                    q: 'How do I edit or delete a session?',
                    a: 'Click "Edit" on a session card to change its dates or Current/Advanced status. Clicking "Delete" permanently removes the session and all its data.',
                    example: 'e.g. Use Edit to switch Current from an ending term to the new term.'
                }
            ]
        };
    }

    // 2. Session Programmes
    if (/^\/admin-dashboard\/session\/[^/]+$/.test(pathname)) {
        return {
            pageTitle: 'Session Programmes',
            pageSummary: 'Select a degree programme workspace or open session-wide Global Settings.',
            faqs: [
                {
                    q: 'How do I manage faculty or programmes for this session?',
                    a: 'Click "Global Settings" to add/edit faculty, configure designation limits, or add degree programmes.',
                    example: 'e.g. Add "M.E. Big Data" under Global Settings > Programs Offered.'
                },
                {
                    q: 'How do I manage students, panels, and settings for a specific course?',
                    a: 'Click on a programme card (such as B.E. CSE or M.E. Big Data) to open that programme’s dashboard.',
                    example: 'e.g. Click "M.E. Big Data" -> Review Panels.'
                }
            ]
        };
    }

    // 3. Global Management
    if (pathname.includes('/global-management')) {
        const section = params.get('section') || 'faculty';
        if (section === 'programmes') {
            return {
                pageTitle: 'Programs Offered',
                pageSummary: 'Add, pause, or import degree programmes for the selected session.',
                faqs: [
                    {
                        q: 'How do I add a new programme to this session?',
                        a: 'Enter the programme name in the Add Programme form and submit. It immediately becomes available for students, guides, and panels.',
                        example: 'e.g. "B.E. CSE" or "M.E. Big Data"'
                    },
                    {
                        q: 'Can I reuse programmes from a previous session?',
                        a: 'Yes, use the Import Programmes option to copy programme definitions from an earlier session without retyping them.',
                        example: 'e.g. Import "B.E. CSE" from December 2025 - May 2026.'
                    },
                    {
                        q: 'What happens if I pause a programme?',
                        a: 'Pausing a programme temporarily blocks non-admin users (students/faculty) of that programme while keeping all existing data intact.',
                        example: 'e.g. Pause a programme while team allocations are being finalized.'
                    }
                ]
            };
        }

        return {
            pageTitle: 'Faculty & Designation Limits',
            pageSummary: 'Manage internal/external faculty accounts and supervision quotas.',
            faqs: [
                {
                    q: 'How do I add a faculty member manually or via CSV?',
                    a: 'Fill out the "Add Faculty Member Manually" form (S.No., Name, Email, Member Type, Designation) or upload a CSV. Their default password is the local part before "@" in their email.',
                    example: 'e.g. S.No: 1, Name: Dr. John, Email: john@univ.edu -> default password: "john"'
                },
                {
                    q: 'How do I change a faculty member’s seniority order?',
                    a: 'Click "View Faculty", click "Edit" on the row, change the S.No. (Seniority) number, and save. The table automatically reloads and re-sorts in ascending order.',
                    example: 'e.g. Change Dr. Parthiban from S.No. 4 to S.No. 2.'
                },
                {
                    q: 'How do Designation Team Limits work?',
                    a: 'Set UG and PG team limits per designation (or upload a CSV). Guides cannot be approved for more teams than their designation allows.',
                    example: 'e.g. Associate Professor -> UG Limit: 4, PG Limit: 3'
                }
            ]
        };
    }

    // 4. Programme: Student Registration
    if (pathname.includes('/user-management')) {
        return {
            pageTitle: 'Student Registration',
            pageSummary: 'Register and maintain students for the active programme.',
            faqs: [
                {
                    q: 'How do I add students in bulk or individually?',
                    a: 'Upload a CSV with columns regno, name, email_id, or use the manual add form. Each student’s default password is <regno>@cs.',
                    example: 'e.g. regno: 2024CS015, name: Alice -> default password: "2024CS015@cs"'
                },
                {
                    q: 'How do I edit or remove a student?',
                    a: 'Click "View Students", then click "Edit" to update name/email/regno, or "Delete" to remove the student and clean up their team references.',
                    example: 'e.g. Edit Alice’s email typo and click Save.'
                }
            ]
        };
    }

    // 5. Programme: Settings
    if (pathname.includes('/admin-settings')) {
        return {
            pageTitle: 'Programme Settings',
            pageSummary: 'Configure team formation rules, guide selection, and review/viva structure.',
            faqs: [
                {
                    q: 'How do I enable solo projects vs. multi-member teams?',
                    a: 'Set Max Team Size to 1 for solo projects, or 2–4 for group teams.',
                    example: 'e.g. Set Max Team Size = 3 for B.E. CSE, or 1 for M.E. Big Data.'
                },
                {
                    q: 'What does "Review 0 Required" do?',
                    a: 'When enabled, Review 0 appears in Review Scheduling, Marking Scheme, and Attendance alongside Review 1, Review 2, Review 3, and Viva.',
                    example: 'e.g. Toggle "Review 0 Required" ON if your department conducts a Zeroth Review.'
                }
            ]
        };
    }

    // 6. Programme: Review Panels
    if (pathname.includes('/review-panels')) {
        return {
            pageTitle: 'Review Panel Management',
            pageSummary: 'Create and maintain review panels for this programme.',
            faqs: [
                {
                    q: 'How can I create a new panel?',
                    a: 'Click "Create New Review Panel", select faculty members from the available list (at most 1 external member), pick 1 internal Coordinator, optionally pick Assistant Coordinators, and click Save.',
                    example: 'e.g. Members: Dr. John, Dr. Lana, Ext. Expert | Coordinator: Dr. John | Asst. Coord: Dr. Lana'
                },
                {
                    q: 'How do I edit an existing panel?',
                    a: 'Click "Edit" in the Actions column of a panel row, add/remove members or update the Coordinator / Assistant Coordinators, and save. Any child viva panels and role permissions sync automatically.',
                    example: 'e.g. Click Edit on "M.E. Big Data Panel 1", uncheck Dr. Lana as Assistant Coordinator, and save.'
                },
                {
                    q: 'How do I delete a panel safely?',
                    a: 'Click "Delete" on the panel row. This unassigns any linked teams, clears its timetable slots, and removes any child viva panels.',
                    example: 'e.g. Delete an unused Panel 2 before reassigning its teams to Panel 1.'
                }
            ]
        };
    }

    // 7. Programme: Allocations
    if (pathname.includes('/allocations')) {
        return {
            pageTitle: 'Allocations (Teams, Guides & Panels)',
            pageSummary: 'Approve teams and guide preferences, and assign teams to review panels.',
            faqs: [
                {
                    q: 'How do I approve a newly formed team or guide request?',
                    a: 'Open the Team Approval or Guide Approval tab, review the pending entries, and click Approve (or Reject with a reason).',
                    example: 'e.g. Approve Team "Alpha" with Guide "Dr. John".'
                },
                {
                    q: 'How do I assign teams to review panels?',
                    a: 'Use Manual Panel Assignment to pick a panel per team, or click Auto-Assign to balance teams across panels while automatically avoiding guide-in-panel conflicts.',
                    example: 'e.g. A team guided by Dr. John cannot be assigned to a panel where Dr. John is a member or coordinator.'
                }
            ]
        };
    }

    // 8. Programme: Attendance & Marks
    if (pathname.includes('/view-attendance')) {
        return {
            pageTitle: 'Attendance & Marks Overview',
            pageSummary: 'View and filter student attendance percentages and final average marks.',
            faqs: [
                {
                    q: 'How is the Average Mark calculated?',
                    a: 'It is an equal-weightage average across all evaluators who graded the student (Guide + Panel Members + Coordinator as panel member), each normalized out of 100.',
                    example: 'e.g. Guide: 80%, Panel 1: 90%, Panel 2: 85% -> Average = (80 + 90 + 85) / 3 = 85.00'
                },
                {
                    q: 'How can I find students below a certain attendance or marks threshold?',
                    a: 'Use the Min/Max Attendance % and Min/Max Marks filter boxes above the table, or search by Register No, Name, Team, Guide, or Panel.',
                    example: 'e.g. Set Max Attendance = 74.99 to list students short on attendance.'
                }
            ]
        };
    }

    // 9. Programme: Review Schedules
    if (pathname.includes('/manage-review-schedules')) {
        return {
            pageTitle: 'Review Schedules',
            pageSummary: 'Monitor review slots and schedules across the programme.',
            faqs: [
                {
                    q: 'Who creates the review time slots?',
                    a: 'Each panel’s Coordinator generates free slots and assigns teams under Coordinator > Review Schedule. This page lets Admin monitor all scheduled slots.',
                    example: 'e.g. Check whether M.E. Big Data Panel 1 has scheduled Review 1 for all its teams.'
                }
            ]
        };
    }

    return {
        pageTitle: 'Admin Control Panel',
        pageSummary: 'Use the left sidebar to navigate between Sessions, Global Settings, and Programme tools.',
        faqs: []
    };
};

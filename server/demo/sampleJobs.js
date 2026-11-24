// Realistic sample applications for the demo. Every company and person is invented.
// Dates are relative to "now", so the demo always looks current.

const DAY = 24 * 60 * 60 * 1000;

const REACT_JD = `We are looking for a frontend intern to help build our customer dashboard.

You will:
- Build accessible interfaces with React and Tailwind CSS
- Work with REST APIs and write unit tests
- Take part in code reviews

We expect good JavaScript, a basic understanding of Git, and at least one project you can show us. TypeScript is a plus.`;

const BACKEND_JD = `Join our platform team as a junior backend engineer.

You will:
- Design and build REST APIs with Node.js and Express
- Model data in MongoDB and write efficient queries
- Add tests and monitoring to the services you own

We expect one year of experience or strong projects, and clear written communication.`;

const FULLSTACK_JD = `Full stack developer for a small product team.

Stack: React, Node.js, MongoDB, Docker, GitHub Actions. You will ship features end to end, talk to users, and keep the codebase healthy.`;

// [company, role, status, days ago applied, options]
// moves: [status, days ago] in order after Applied
const ROWS = [
  ["CloudNest", "Software Engineer Intern", "Interview", 16, {
    location: "Remote", jobType: "Remote", source: "LinkedIn", priority: "High", starred: true, salary: [70000, 90000],
    moves: [["Interview", 5]], description: FULLSTACK_JD,
    notes: "Recruiter call went well. They use React Query and care about testing.\nRevise: event loop, indexing, system design basics.",
    contacts: [{ name: "Sara Malik", role: "Talent partner", email: "sara.malik@example.com" }],
    interviews: [
      { title: "Recruiter call", inDays: -4, hour: 11, mode: "Phone", notes: "Talked about the team and notice period." },
      { title: "Technical round", inDays: 2, hour: 15, mode: "Online", location: "https://meet.example.com/cloudnest", notes: "Pair programming, 60 minutes." },
    ],
  }],
  ["Northwind Labs", "Frontend Intern", "Applied", 9, {
    location: "Lahore", jobType: "Hybrid", source: "LinkedIn", priority: "High", starred: true, salary: [45000, 60000],
    followUpIn: 1, description: REACT_JD, notes: "Mention the dashboard project in the follow-up.",
    contacts: [{ name: "Bilal Ahmed", role: "Engineering manager", email: "bilal@example.com", phone: "+92 300 0000000" }],
  }],
  ["Bytecraft", "Full Stack Developer", "Offer", 34, {
    location: "Remote", jobType: "Remote", source: "Referral", priority: "High", starred: true, salary: [120000, 150000],
    moves: [["Interview", 24], ["Offer", 3]], description: FULLSTACK_JD,
    notes: "Offer: PKR 135k, starts on the 1st. Need to reply by Friday.",
    contacts: [{ name: "Hina Raza", role: "CTO", email: "hina@example.com" }],
    interviews: [
      { title: "Technical round", inDays: -22, hour: 14, mode: "Online" },
      { title: "Final round", inDays: -10, hour: 16, mode: "Onsite", location: "Gulberg office" },
    ],
  }],
  ["Pixel Forge", "MERN Stack Intern", "Applied", 12, {
    location: "Karachi", jobType: "Onsite", source: "Rozee", salary: [40000, 50000], followUpIn: -1, description: FULLSTACK_JD,
  }],
  ["Lumen Health", "React Developer", "Interview", 21, {
    location: "Islamabad", jobType: "Hybrid", source: "Company website", priority: "Medium", salary: [90000, 120000],
    moves: [["Interview", 8]], description: REACT_JD, notes: "Healthcare startup, series A.",
    interviews: [{ title: "Hiring manager chat", inDays: 6, hour: 12, mode: "Online", location: "https://meet.example.com/lumen" }],
  }],
  ["Meridian Systems", "Backend Engineer", "Rejected", 41, {
    location: "Lahore", jobType: "Onsite", source: "Indeed", salary: [100000, 130000], moves: [["Rejected", 30]], description: BACKEND_JD,
    notes: "Rejected by email. They wanted Java experience.",
  }],
  ["Harbor Analytics", "Data Engineer Intern", "Applied", 4, {
    location: "Karachi", jobType: "Hybrid", source: "LinkedIn", followUpIn: 5, salary: [50000, 65000],
  }],
  ["Copperline", "Junior Frontend Developer", "Interview", 28, {
    location: "Remote", jobType: "Remote", source: "Referral", priority: "Medium", salary: [80000, 100000], moves: [["Interview", 14]],
    description: REACT_JD,
    interviews: [{ title: "Take-home review", inDays: -2, hour: 17, mode: "Online", notes: "Waiting for feedback." }],
    contacts: [{ name: "Omar Siddiqui", role: "Frontend lead", email: "omar@example.com" }],
  }],
  ["Fieldstone", "Software Engineer Intern", "Applied", 0, { location: "Lahore", jobType: "Onsite", source: "LinkedIn", followUpIn: 7, priority: "Medium" }],
  ["Quarry AI", "ML Engineer Intern", "Rejected", 52, { location: "Remote", jobType: "Remote", source: "LinkedIn", moves: [["Interview", 43], ["Rejected", 36]], notes: "Good feedback, but they chose someone with a research background." }],
  ["Tidewater", "Node.js Developer", "Applied", 6, { location: "Karachi", jobType: "Hybrid", source: "Rozee", salary: [85000, 110000], description: BACKEND_JD, followUpIn: 3 }],
  ["Glasshouse", "UI Engineer", "Applied", 18, { location: "Remote", jobType: "Remote", source: "Company website", priority: "Low", salary: [95000, 125000] }],
  ["Northgate Bank", "Graduate Trainee, IT", "Rejected", 60, { location: "Karachi", jobType: "Onsite", source: "Glassdoor", moves: [["Rejected", 49]], priority: "Low" }],
  ["Papertrail", "Full Stack Intern", "Interview", 25, {
    location: "Lahore", jobType: "Hybrid", source: "Referral", priority: "High", moves: [["Interview", 10]], salary: [55000, 70000], description: FULLSTACK_JD,
    interviews: [{ title: "System design", inDays: 9, hour: 10, mode: "Onsite", location: "DHA Phase 5" }],
  }],
  ["Saffron Commerce", "Shopify Developer", "Applied", 23, { location: "Remote", jobType: "Remote", source: "Indeed", priority: "Low" }],
  ["Aldermoor", "QA Engineer", "Rejected", 38, { location: "Islamabad", jobType: "Onsite", source: "Rozee", moves: [["Rejected", 33]] }],
  ["Vantage Maps", "Frontend Developer", "Applied", 14, { location: "Remote", jobType: "Remote", source: "LinkedIn", salary: [110000, 140000], description: REACT_JD }],
  ["Greenfield Robotics", "Embedded Intern", "Rejected", 66, { location: "Islamabad", jobType: "Onsite", source: "Company website", moves: [["Rejected", 58]], priority: "Low" }],
  ["Loopwell", "Software Engineer", "Applied", 30, { location: "Remote", jobType: "Remote", source: "LinkedIn" }],
  ["Kestrel Pay", "Backend Intern", "Offer", 47, {
    location: "Lahore", jobType: "Hybrid", source: "Company website", moves: [["Interview", 37], ["Offer", 19]], salary: [60000, 60000],
    description: BACKEND_JD, notes: "Accepted verbally, then Bytecraft replied. Decide this week.",
  }],
  ["Orchard Labs", "React Native Intern", "Applied", 36, { location: "Lahore", jobType: "Onsite", source: "Indeed" }],
  ["Basecamp Studio", "Web Developer", "Rejected", 74, { location: "Karachi", jobType: "Hybrid", source: "LinkedIn", moves: [["Rejected", 69]] }],
];

export function buildSampleJobs(now = new Date()) {
  const t = now.getTime();
  const ago = (days) => new Date(t - days * DAY);
  // date-only fields are stored as UTC midnight
  const dateOnly = (offset) => new Date(new Date(t + offset * DAY).toISOString().slice(0, 10) + "T00:00:00.000Z");
  // interview times: whole hours, Karachi time (UTC+5)
  const at = (offset, hour) => {
    const d = dateOnly(offset);
    d.setUTCHours(hour - 5);
    return d;
  };

  return ROWS.map(([company, role, status, appliedAgo, o]) => ({
    company,
    role,
    status,
    link: "https://example.com/careers",
    appliedDate: dateOnly(-appliedAgo),
    location: o.location || "",
    jobType: o.jobType || "",
    source: o.source || "",
    priority: o.priority || "Medium",
    salaryMin: o.salary?.[0] ?? null,
    salaryMax: o.salary?.[1] ?? null,
    salaryCurrency: "PKR",
    followUpDate: o.followUpIn === undefined ? null : dateOnly(o.followUpIn),
    starred: Boolean(o.starred),
    description: o.description || "",
    notes: o.notes || "",
    contacts: o.contacts || [],
    interviews: (o.interviews || []).map(({ inDays, hour, ...iv }) => ({ ...iv, date: at(inDays, hour) })),
    statusHistory: [
      { status: "Applied", date: ago(appliedAgo) },
      ...(o.moves || []).map(([s, d]) => ({ status: s, date: ago(d) })),
    ],
    createdAt: ago(appliedAgo),
    updatedAt: ago(o.moves?.at(-1)?.[1] ?? appliedAgo),
  }));
}

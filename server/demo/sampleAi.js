// Fixed AI answers for the demo, so visitors can see the feature and
// the demo can never spend the owner's Claude credits. The UI labels them as samples.

export const sampleMatch = {
  sample: true,
  score: 78,
  summary: "Strong React and API experience that fits the role. Testing and TypeScript are the main gaps.",
  matchedSkills: ["React", "Tailwind CSS", "REST APIs", "Git", "JavaScript"],
  missingSkills: ["TypeScript", "Unit testing"],
  tips: [
    "Add one line about tests you wrote, with the tool name.",
    "Mention how many users or requests your dashboard project handled.",
    "Put a link to your best project next to your name.",
  ],
};

export const sampleLetter = {
  sample: true,
  letter: `Dear Hiring Manager,

I am applying for the frontend role on your team. Over the last year I have built two full stack projects with React, Node.js and MongoDB, and the part I enjoy most is turning a rough idea into an interface people understand straight away.

My most recent project is a job tracking dashboard with a drag and drop board, analytics and email reminders. I designed the component library, built the REST API behind it and added rate limiting and input validation. Along the way I learned to keep components small, to test the parts that break, and to write commit messages my teammates can follow.

Your posting mentions accessible interfaces and code reviews. Both are habits I already work on: I check keyboard navigation and contrast on every page I ship, and I ask for reviews early.

I would be glad to walk you through the project and hear how your team works.

Sincerely,
Ayesha Khan`,
};

export const sampleQuestions = {
  sample: true,
  technical: [
    { question: "What causes a React component to re-render, and how would you avoid unnecessary renders?", tip: "State, props and context changes. Mention memo, stable references and moving state down." },
    { question: "How would you add an index to speed up a slow MongoDB query?", tip: "Read the query first, use explain, order fields by equality, sort, then range." },
    { question: "What is the difference between authentication and authorization?", tip: "Who you are versus what you may do. Give an example from your own API." },
    { question: "How do you make a custom dropdown keyboard accessible?", tip: "Roles, focus management, arrow keys, Escape, and using a tested primitive." },
  ],
  behavioral: [
    { question: "Tell me about a bug that took you a long time to find.", tip: "Describe how you narrowed it down, what it was, and what you changed afterwards." },
    { question: "Describe a time you disagreed with a teammate.", tip: "Focus on the decision and how you reached it, not on who was right." },
  ],
  toAsk: [
    "What would a successful first three months look like?",
    "How does a change go from idea to production here?",
    "Who would I learn from day to day?",
  ],
};

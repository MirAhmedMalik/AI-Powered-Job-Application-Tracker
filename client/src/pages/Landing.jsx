import { Link } from "react-router-dom";
import { CalendarDays, ClipboardCheck, Command, FileDown, Gauge, History, Search, Smartphone, UsersRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, Logo } from "../components/ui";
import ThemeToggle from "../components/layout/ThemeToggle";
import TryDemoButton from "../components/demo/TryDemoButton";
import { BoardPreview, FunnelPreview, MatchPreview, ReminderPreview } from "../components/marketing/ProductPreview";

const container = "max-w-6xl mx-auto px-4 sm:px-6";

const FEATURES = [
  {
    title: "Reminders that reach you",
    text: "Set a follow-up date and an email arrives that morning. Interviews get one within 24 hours of the start.",
    Visual: ReminderPreview,
  },
  {
    title: "Numbers you can act on",
    text: "See how many applications get a reply, how many become interviews, and which job boards work for you.",
    Visual: FunnelPreview,
  },
  {
    title: "Preparation for each role",
    text: "Compare your CV with a job description, draft a cover letter, and practise likely interview questions.",
    Visual: MatchPreview,
  },
];

const DETAILS = [
  { icon: Search, title: "Job finder", text: "Ads from public job boards in one list, always with a link to the source." },
  { icon: Gauge, title: "Match scores", text: "Upload your CV and see how well each ad fits, with the reason." },
  { icon: ClipboardCheck, title: "Prepared applications", text: "The agent fills in a form, stops, and waits for your approval. You press Submit." },
  { icon: CalendarDays, title: "Calendar", text: "Follow-ups and interviews on one month view." },
  { icon: UsersRound, title: "Contacts", text: "Recruiter names, emails and phone numbers stay with the job." },
  { icon: History, title: "Status history", text: "Every move from applied to offer is dated for you." },
  { icon: Command, title: "Command search", text: "Press Ctrl K to find a job or jump to any page." },
  { icon: FileDown, title: "CSV export", text: "Download everything for Excel or Google Sheets." },
  { icon: Smartphone, title: "Phone and desktop", text: "The same board on every screen, light or dark." },
];

const STEPS = [
  ["Add the job", "Company and role are enough. Link, salary and description are optional."],
  ["Move it along", "Drag the card as you hear back. Log the interview time and who you spoke to."],
  ["Follow up on time", "Your reminder arrives by email with the contact and your notes inside."],
];

export default function Landing() {
  const { user } = useAuth();
  const cta = user ? { to: "/dashboard", label: "Open dashboard" } : { to: "/register", label: "Create free account" };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur">
        <div className={`${container} h-14 flex items-center justify-between gap-4`}>
          <Logo />
          <nav className="flex items-center gap-1" aria-label="Main">
            <Button asChild variant="ghost" className="hidden sm:inline-flex"><Link to="/find">Find jobs</Link></Button>
            <a href="#features" className="btn btn-ghost hidden md:inline-flex">Features</a>
            <a href="#how" className="btn btn-ghost hidden md:inline-flex">How it works</a>
            <ThemeToggle />
            {user ? (
              <Button asChild><Link to="/dashboard">Dashboard</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost"><Link to="/login">Log in</Link></Button>
                <Button asChild className="hidden sm:inline-flex"><Link to="/register">Sign up</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className={`${container} pt-16 sm:pt-24`}>
          <div className="max-w-3xl">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-[-0.03em] leading-[1.06]">
              Every application, follow-up and interview in one place.
            </h1>
            <p className="mt-6 text-lg text-muted max-w-xl text-pretty">
              JobTracker keeps your job search on one board, emails you when it is time to follow up, and helps you prepare for each interview.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to={cta.to}>{cta.label}</Link></Button>
              {!user && <TryDemoButton variant="secondary" size="lg" />}
            </div>
          </div>
          {!user && <p className="mt-3 text-sm text-muted">The demo opens with sample data. No sign-up.</p>}
          <BoardPreview className="mt-12 sm:mt-16" />
          <p className="mt-3 text-xs text-muted text-center">Sample data. Company names are invented.</p>
        </section>

        <section id="features" className={`${container} pt-24 sm:pt-32 scroll-mt-14`}>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.02em] max-w-2xl">Less remembering, more applying.</h2>
          <div className="mt-12 grid lg:grid-cols-3 gap-6">
            {FEATURES.map(({ title, text, Visual }) => (
              <article key={title} className="rounded-2xl border border-border bg-surface-2/60 p-6 flex flex-col">
                <div className="flex-1 flex flex-col justify-center lg:min-h-56"><Visual /></div>
                <h3 className="mt-6 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted text-pretty">{text}</p>
              </article>
            ))}
          </div>
          <dl className="mt-16 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
            {DETAILS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3">
                <Icon className="size-4 mt-1 text-accent shrink-0" aria-hidden />
                <div>
                  <dt className="font-medium">{title}</dt>
                  <dd className="text-sm text-muted mt-0.5">{text}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>

        <section id="how" className={`${container} pt-24 sm:pt-32 scroll-mt-14`}>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.02em]">How it works</h2>
          <ol className="mt-12 grid md:grid-cols-3 gap-8">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="border-t border-border-strong pt-4">
                <p className="text-sm text-muted tabular-nums">Step {i + 1}</p>
                <h3 className="mt-2 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted text-pretty">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={`${container} py-24 sm:py-32`}>
          <div className="rounded-2xl border border-border bg-surface p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">Start with the job you applied to today.</h2>
              <p className="mt-3 text-muted text-pretty">
                Your jobs are visible only to your account, passwords are stored hashed, and you can export everything whenever you like.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to={cta.to}>{cta.label}</Link></Button>
              {!user && <TryDemoButton variant="secondary" size="lg" />}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className={`${container} py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-muted`}>
          <Logo />
          <p>© {new Date().getFullYear()} JobTracker</p>
        </div>
      </footer>
    </div>
  );
}

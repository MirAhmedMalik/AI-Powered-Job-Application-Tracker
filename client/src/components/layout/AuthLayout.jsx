import { Logo } from "../ui";
import { WeekPreview } from "../marketing/ProductPreview";
import ThemeToggle from "./ThemeToggle";

// form on the left; on desktop a quiet panel with a product preview on the right
export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-2">
      <div className="flex flex-col px-4 sm:px-8 py-4">
        <header className="flex items-center justify-between h-10">
          <Logo />
          <ThemeToggle />
        </header>
        <main className="flex-1 grid place-items-center py-10">
          <div className="w-full max-w-sm animate-fade-in">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-muted mt-1 mb-8">{subtitle}</p>
            {children}
          </div>
        </main>
      </div>

      <aside className="hidden lg:grid place-items-center border-l border-border bg-surface-2 p-12">
        <div className="w-full max-w-md">
          <WeekPreview />
          <p className="mt-8 text-lg font-medium tracking-tight text-balance">Know what to do next for every application.</p>
          <p className="mt-2 text-muted">Follow-up dates and interviews land in one list, and an email reaches you on the day.</p>
        </div>
      </aside>
    </div>
  );
}

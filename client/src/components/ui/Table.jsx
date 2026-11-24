import { cn } from "../../lib/format";

// <Table label="Jobs"><THead><TR><TH>Role</TH></TR></THead><TBody><TR><TD /></TR></TBody></Table>
export function Table({ label, className = "", children }) {
  return (
    <div className="card overflow-hidden">
      <div className="relative overflow-x-auto">
        <table aria-label={label} className={cn("w-full text-sm", className)}>{children}</table>
      </div>
    </div>
  );
}

export const THead = ({ children }) => (
  <thead className="border-b border-border text-left text-[13px] text-muted">{children}</thead>
);

export const TBody = ({ children }) => <tbody className="divide-y divide-border">{children}</tbody>;

export const TR = ({ className = "", ...props }) => (
  <tr className={cn("transition-colors", props.onClick && "cursor-pointer hover:bg-surface-2/60", className)} {...props} />
);

export const TH = ({ className = "", srOnly, children, ...props }) => (
  <th scope="col" className={cn("h-10 px-3 font-medium whitespace-nowrap", className)} {...props}>
    {srOnly ? <span className="sr-only">{children}</span> : children}
  </th>
);

export const TD = ({ className = "", ...props }) => <td className={cn("px-3 py-3", className)} {...props} />;

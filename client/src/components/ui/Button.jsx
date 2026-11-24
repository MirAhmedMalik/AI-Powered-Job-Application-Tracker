import { forwardRef } from "react";
import { Slot } from "radix-ui";
import { cn } from "../../lib/format";
import { Spinner } from "./Feedback";

const SIZES = { sm: "btn-sm", md: "", lg: "btn-lg", icon: "btn-icon" };

// <Button variant="primary|secondary|ghost|danger" size="sm|md|lg|icon" loading />
// Use asChild to style a link: <Button asChild><Link to="/x">Open</Link></Button>
const Button = forwardRef(function Button(
  { variant = "primary", size = "md", loading = false, asChild = false, disabled, className, children, type, ...props },
  ref
) {
  const cls = cn("btn", `btn-${variant}`, SIZES[size], className);
  if (asChild) return <Slot.Root ref={ref} className={cls} {...props}>{children}</Slot.Root>;
  return (
    <button ref={ref} type={type || "button"} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Spinner />}
      {children}
    </button>
  );
});

export default Button;

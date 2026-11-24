import { Link } from "react-router-dom";
import { ChevronRight, ClipboardCheck } from "lucide-react";
import { Alert, Button, Card, CompanyAvatar, EmptyState, PageHeader, Skeleton } from "../components/ui";
import ApplicationBadge from "../components/agent/ApplicationBadge";
import { AgentOff, useCapabilities } from "../components/agent/PostingParts";
import { useAuth } from "../context/AuthContext";
import useFetch from "../hooks/useFetch";
import { applicationsApi } from "../services/agent";
import { fmtDateTime } from "../lib/format";

export default function Applications() {
  const { user } = useAuth();
  const caps = useCapabilities();
  const { data, loading, error, reload } = useFetch(() => applicationsApi.list(), []);
  const waiting = (data || []).filter((a) => a.status === "awaiting_approval").length;

  return (
    <>
      <PageHeader title="Applications" subtitle={waiting ? `${waiting} waiting for your approval` : "Forms the agent prepared for you. Nothing is sent without your approval."} />
      <AgentOff caps={caps} />
      {caps.known && caps.agent && !caps.apply && (
        <Alert tone="info" className="mb-4">{user?.isDemo ? "Preparing forms is off in the demo." : "Filling in forms works only when the agent runs on your own computer. You can still apply on the company page."}</Alert>
      )}
      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>
      {loading && !data ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : !data?.length ? (
        !error && <EmptyState icon={ClipboardCheck} title="No prepared applications" text="Choose Prepare application on a Greenhouse or Lever job. You check the filled form before anything happens." action={<Button asChild><Link to="/matches">See matches</Link></Button>} />
      ) : (
        <Card as="ul" className="divide-y divide-border">
          {data.map((a) => (
            <li key={a.id}>
              <Link to={`/applications/${a.id}`} className="flex items-center gap-3 p-4 hover:bg-surface-2/60 transition-colors">
                <CompanyAvatar name={a.company} size="size-9" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{a.title}</p>
                  <p className="text-[13px] text-muted truncate">{a.company}, {fmtDateTime(a.createdAt)}</p>
                </div>
                <ApplicationBadge status={a.status} />
                <ChevronRight className="size-4 text-muted hidden sm:block" aria-hidden />
              </Link>
            </li>
          ))}
        </Card>
      )}
    </>
  );
}

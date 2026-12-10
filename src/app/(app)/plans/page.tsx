import Link from "next/link";
import { BookOpenText, CalendarClock } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import { PageContainer, PageHeader } from "@/components/shell";

export const metadata = { title: "Learning Plans" };

export default function PlansPage() {
  return (
    <PageContainer>
      <PageHeader title="Learning Plans" subtitle="Structured learning schedules with daily tasks." />
      <EmptyState
        icon={<CalendarClock size={20} aria-hidden />}
        title="Learning plans arrive in version 1.2"
        body="Plans will sequence lessons and review sessions toward a target date, adapting when you miss a day. Right now, spaced-repetition reviews already do the daily-scheduling job inside every deck."
        action={
          <Link href="/create">
            <Button variant="secondary">
              <BookOpenText size={15} aria-hidden />
              Create study material
            </Button>
          </Link>
        }
      />
    </PageContainer>
  );
}

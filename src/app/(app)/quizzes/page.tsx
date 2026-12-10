import Link from "next/link";
import { BookOpenText, ListChecks } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import { PageContainer, PageHeader } from "@/components/shell";

export const metadata = { title: "Quizzes" };

export default function QuizzesPage() {
  return (
    <PageContainer>
      <PageHeader title="Quizzes" subtitle="Practice quizzes and results." />
      <EmptyState
        icon={<ListChecks size={20} aria-hidden />}
        title="Quizzes arrive in version 1.1"
        body="The MVP focuses on doing one thing exceptionally well: flashcards with reliable source handling. Quiz generation — multiple choice, multiple select, true/false, and results with explanations — is next on the roadmap."
        action={
          <Link href="/create">
            <Button variant="secondary">
              <BookOpenText size={15} aria-hidden />
              Create flashcards instead
            </Button>
          </Link>
        }
      />
    </PageContainer>
  );
}

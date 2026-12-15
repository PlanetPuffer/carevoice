import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/PageHeader";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

export function PlaceholderPage({ title }: { title: string }) {
  useDocumentTitle(title);
  return (
    <>
      <PageHeader title={title} />
      <Card className="px-6 py-16 text-center">
        <p className="text-[15px] text-muted">This screen is not available yet.</p>
      </Card>
    </>
  );
}

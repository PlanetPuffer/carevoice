import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

export function NotFoundPage() {
  useDocumentTitle("Not found");
  return (
    <Card className="mx-auto mt-12 max-w-md px-8 py-12 text-center">
      <p className="tabular text-sm font-medium text-primary-strong">404</p>
      <h1 className="mt-2 font-display text-2xl font-medium">Nothing here</h1>
      <p className="mt-2 text-[15px] text-muted">The page may have moved, or it belongs to another account.</p>
      <Button asChild className="mt-6">
        <Link to="/">Back to dashboard</Link>
      </Button>
    </Card>
  );
}

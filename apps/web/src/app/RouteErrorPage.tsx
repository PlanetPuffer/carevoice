import { RotateCw } from "lucide-react";
import { useRouteError } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

// Browsers word a failed dynamic import differently: Chrome and Firefox name the module, Safari does not.
const STALE_CHUNK = /dynamically imported module|Importing a module script failed/i;

/** A screen's code could not load or render. After a deploy, the old file names are gone until a reload. */
export function RouteErrorPage() {
  const error = useRouteError();
  const updated = error instanceof Error && STALE_CHUNK.test(error.message);
  useDocumentTitle(updated ? "Update available" : "Something went wrong");

  return (
    <Card role="alert" className="mx-auto mt-12 max-w-md px-8 py-12 text-center">
      <h1 className="font-display text-2xl font-medium">
        {updated ? "CareVoice was updated" : "Something went wrong"}
      </h1>
      <p className="mt-2 text-[15px] text-muted">
        {updated
          ? "Reload to get the latest version. Anything you saved is kept."
          : "This page could not be shown. Reloading usually fixes it."}
      </p>
      <Button className="mt-6" onClick={() => window.location.reload()}>
        <RotateCw aria-hidden="true" />
        Reload
      </Button>
    </Card>
  );
}

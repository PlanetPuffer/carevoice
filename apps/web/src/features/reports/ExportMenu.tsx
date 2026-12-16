import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, FileText, FileType2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { apiFile, ApiError } from "@/lib/api";
import { useFullAppOnly } from "@/components/FullAppOnly";
import { capabilities } from "@/lib/runtime";
import { auditKey } from "./useReport";

type Format = "pdf" | "docx";

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking straight away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportMenu({ reportId }: { reportId: number }) {
  const queryClient = useQueryClient();
  const fullAppOnly = useFullAppOnly();
  const download = useMutation({
    mutationFn: async (format: Format) => {
      const { blob, filename } = await apiFile(`/reports/${reportId}/export?format=${format}`);
      saveFile(blob, filename ?? `carevoice-report-${reportId}.${format}`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: auditKey(reportId) }),
  });

  if (!capabilities.export) {
    return (
      <>
        <Button variant="secondary" {...fullAppOnly.props}>
          <Download aria-hidden="true" />
          Export
        </Button>
        {fullAppOnly.explanation}
      </>
    );
  }

  return (
    <div className="relative">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" disabled={download.isPending}>
            {download.isPending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
            {download.isPending ? "Exporting…" : "Export"}
            <ChevronDown aria-hidden="true" className="-mr-1 text-muted" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => download.mutate("pdf")}>
            <FileText aria-hidden="true" />
            PDF document
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => download.mutate("docx")}>
            <FileType2 aria-hidden="true" />
            Word document (.docx)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {download.isError && (
        <p
          role="alert"
          className="absolute right-0 top-full z-10 mt-2 w-64 rounded-md border border-warn/30 bg-warn-soft px-3 py-2 text-[13px] text-warn-ink shadow-pop"
        >
          {download.error instanceof ApiError && download.error.detail
            ? download.error.detail
            : "Could not export the report. Try again."}
        </p>
      )}
    </div>
  );
}

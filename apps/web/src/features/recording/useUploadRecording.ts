import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { upload } from "@/lib/api";
import { updateEncounter } from "@/features/encounters/useEncounter";
import type { Recording } from "@/lib/types";

type UploadInput = { file: Blob; filename: string };

export function useUploadRecording(encounterId: number) {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);

  const mutation = useMutation({
    mutationFn: ({ file, filename }: UploadInput) => {
      setProgress(0);
      const form = new FormData();
      form.append("file", file, filename);
      return upload<Recording>(`/encounters/${encounterId}/recordings`, form, { onProgress: setProgress });
    },
    onSuccess: (recording) => {
      void queryClient.invalidateQueries({ queryKey: ["patient"] });
      void queryClient.invalidateQueries({ queryKey: ["patients"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      // Adding it to the visit starts the polling that picks up the transcript.
      return updateEncounter(queryClient, encounterId, (encounter) =>
        encounter.recordings.some((r) => r.id === recording.id)
          ? encounter
          : { ...encounter, recordings: [...encounter.recordings, recording] },
      );
    },
  });

  return { ...mutation, progress };
}

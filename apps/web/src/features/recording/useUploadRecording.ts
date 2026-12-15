import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { upload } from "@/lib/api";
import type { EncounterDetail, Recording } from "@/lib/types";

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
      // Adding it to the visit starts the polling that picks up the transcript.
      queryClient.setQueryData<EncounterDetail>(["encounter", encounterId], (encounter) =>
        encounter && { ...encounter, recordings: [...encounter.recordings, recording] },
      );
      queryClient.invalidateQueries({ queryKey: ["patient"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  return { ...mutation, progress };
}

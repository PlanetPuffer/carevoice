import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { Template, TemplateField } from "@/lib/types";

export const templatesKey = ["templates"];

export type TemplateInput = {
  name: string;
  description: string;
  fields: TemplateField[];
  sourceFilename: string | null;
};

export function useTemplates() {
  return useQuery({ queryKey: templatesKey, queryFn: () => api<Template[]>("/templates") });
}

/** Creates a template, or replaces one when `id` is given. */
export function useSaveTemplate(id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TemplateInput) =>
      id === undefined
        ? api<Template>("/templates", { method: "POST", json: input })
        : api<Template>(`/templates/${id}`, { method: "PUT", json: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: templatesKey }),
  });
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/templates/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: templatesKey }),
  });
}

/** The server's reason, including the per-field messages a 400 carries. */
export function saveErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "Could not save the template. Try again.";
  const details = Object.entries(error.errors).map(([field, message]) => `${field} ${message}`);
  return [error.detail, ...details].filter(Boolean).join(" ") || "Could not save the template. Try again.";
}

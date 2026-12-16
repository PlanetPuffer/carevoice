import { preview } from "./runtime";

/** How the API client reaches the server. The GitHub Pages build swaps in an in-browser backend. */
export type Transport = {
  /** Same contract as window.fetch. */
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** POSTs multipart data and reports the fraction sent so far; rejects only when the server cannot be reached. */
  upload: (url: string, form: FormData, headers: Headers, onProgress?: (fraction: number) => void) => Promise<Response>;
};

/** Uses XMLHttpRequest for uploads because fetch cannot report upload progress. */
const browserTransport: Transport = {
  fetch: (url, init) => fetch(url, init),
  upload: (url, form, headers, onProgress) =>
    new Promise<Response>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      headers.forEach((value, name) => xhr.setRequestHeader(name, value));
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
      };
      xhr.onerror = () => reject(new TypeError("Network request failed"));
      xhr.onload = () => {
        const contentType = xhr.getResponseHeader("Content-Type");
        resolve(
          new Response(xhr.status === 204 ? null : xhr.responseText, {
            status: xhr.status,
            statusText: xhr.statusText,
            headers: contentType ? { "Content-Type": contentType } : {},
          }),
        );
      };
      xhr.send(form);
    }),
};

// A promise, so the preview backend loads only in the build that uses it; the other builds resolve at once.
export const transport: Promise<Transport> = preview
  ? import("@/preview/transport").then((m) => m.previewTransport)
  : Promise.resolve(browserTransport);

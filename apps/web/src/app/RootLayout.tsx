import { Outlet, ScrollRestoration, type Location } from "react-router-dom";

// Every full page load has the key "default", so one page's saved position must not be given to another.
const scrollKey = ({ key, pathname, hash }: Location) => (key === "default" ? pathname + hash : key);

export function RootLayout() {
  return (
    <>
      <Outlet />
      <ScrollRestoration getKey={scrollKey} />
    </>
  );
}

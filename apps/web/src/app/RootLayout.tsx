import { useState } from "react";
import { Outlet, ScrollRestoration, useLocation, useNavigationType, type Location } from "react-router-dom";
import { ReturningContext } from "@/lib/returning";

// Every full page load has the key "default", so one page's saved position must not be given to another.
const scrollKey = ({ key, pathname, hash }: Location) => (key === "default" ? pathname + hash : key);

export function RootLayout() {
  // Loading a page counts as a "POP" too, so Back and Forward are the ones after the app has moved.
  const location = useLocation();
  const [loadedAt] = useState(location);
  const [moved, setMoved] = useState(false);
  if (!moved && location !== loadedAt) setMoved(true);
  const returning = useNavigationType() === "POP" && moved;

  return (
    <ReturningContext.Provider value={returning}>
      <Outlet />
      <ScrollRestoration getKey={scrollKey} />
    </ReturningContext.Provider>
  );
}

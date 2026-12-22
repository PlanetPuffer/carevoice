import { createContext } from "react";

/** Whether Back or Forward led here. Opening or reloading a page does not count. */
export const ReturningContext = createContext(false);

import { createContext, useContext } from "react";

/**
 * Lets pages that hide the Topbar (Documents, the editor) offer their own sidebar toggle,
 * so the navigation is never out of reach after the sidebar is collapsed.
 */
export interface SidebarControl {
  collapsed: boolean;
  /** Opens the drawer on mobile; expands/collapses the sidebar on desktop. */
  toggle: () => void;
}

export const SidebarControlContext = createContext<SidebarControl | null>(null);

export const useSidebarControl = () => useContext(SidebarControlContext);

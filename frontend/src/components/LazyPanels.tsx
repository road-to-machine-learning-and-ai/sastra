import { lazy, Suspense, useState, type ComponentProps, type ReactNode } from "react";
import { useSelector } from "react-redux";
import { useListDocumentsQuery } from "../features/chat/chatApi";
import type { RootState } from "../store";

/*
 * Drawers and modals that are not part of the first paint. Each one is split into its own
 * chunk, fetched the first time it opens, and then stays mounted (as it always was before),
 * so internal state such as form inputs, a running agent stream or an audio preview
 * survives closing and re-opening exactly as it did.
 */
const AgentPanel = lazy(() => import("../features/agent/AgentPanel"));
const AuthModal = lazy(() => import("../features/auth/AuthModal"));
const DirectoryPanel = lazy(() => import("../features/directory/DirectoryPanel"));
const DocumentsPanel = lazy(() => import("../features/documents/DocumentsPanel"));
const PinnedMessagesDrawer = lazy(() => import("../features/pin/PinnedMessagesDrawer"));
const SettingsModal = lazy(() => import("./SettingsModal"));

/** Renders nothing until `open` first becomes true, then keeps `children` mounted for good. */
function MountOnceOpened({ open, children }: { open: boolean; children: ReactNode }) {
  const [hasOpened, setHasOpened] = useState(open);
  if (open && !hasOpened) setHasOpened(true);
  if (!hasOpened) return null;
  return <Suspense fallback={null}>{children}</Suspense>;
}

export function LazyAgentPanel() {
  const open = useSelector((s: RootState) => s.agent.open);
  return (
    <MountOnceOpened open={open}>
      <AgentPanel />
    </MountOnceOpened>
  );
}

export function LazyAuthModal() {
  const open = useSelector((s: RootState) => s.auth.authModalOpen);
  return (
    <MountOnceOpened open={open}>
      <AuthModal />
    </MountOnceOpened>
  );
}

export function LazyDirectoryPanel() {
  const open = useSelector((s: RootState) => s.directory.open);
  return (
    <MountOnceOpened open={open}>
      <DirectoryPanel />
    </MountOnceOpened>
  );
}

export function LazyDocumentsPanel(props: ComponentProps<typeof DocumentsPanel>) {
  // DocumentsPanel subscribes to the document list while still closed, so the list is already
  // loaded when the drawer first opens. Keep that subscription from app start here so deferring
  // the panel's code does not change when the list is fetched.
  useListDocumentsQuery();
  return (
    <MountOnceOpened open={props.open}>
      <DocumentsPanel {...props} />
    </MountOnceOpened>
  );
}

export function LazyPinnedMessagesDrawer(props: ComponentProps<typeof PinnedMessagesDrawer>) {
  return (
    <MountOnceOpened open={props.open}>
      <PinnedMessagesDrawer {...props} />
    </MountOnceOpened>
  );
}

export function LazySettingsModal(props: ComponentProps<typeof SettingsModal>) {
  return (
    <MountOnceOpened open={props.open}>
      <SettingsModal {...props} />
    </MountOnceOpened>
  );
}

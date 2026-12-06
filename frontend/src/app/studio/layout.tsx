import type { ReactNode } from "react";
import { Workspace } from "../../components/workspace";

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <><Workspace/>{children}</>;
}

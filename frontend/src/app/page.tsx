import { Workspace } from "@/components/workspace";
import { Suspense } from "react";
export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="loading" role="status">
          Loading workspace…
        </main>
      }
    >
      <Workspace />
    </Suspense>
  );
}

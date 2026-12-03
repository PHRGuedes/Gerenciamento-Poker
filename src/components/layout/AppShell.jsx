import { MobileHeader } from "@/components/layout/MobileHeader";
import { RealtimeSync } from "@/components/layout/RealtimeSync";
import { Sidebar } from "@/components/layout/Sidebar";

export function AppShell({ profile, userEmail, children }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-zinc-950 text-zinc-100">
      <RealtimeSync />
      <Sidebar profile={profile} userEmail={userEmail} />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <MobileHeader profile={profile} userEmail={userEmail} />

        <main className="w-full min-w-0 flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

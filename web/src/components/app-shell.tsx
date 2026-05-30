import Link from "next/link";
import { Clapperboard, FileVideo, Settings } from "lucide-react";
import { cn } from "@/lib/cn";
import { TopNav } from "@/components/top-nav";

export function AppShell({
  children,
  title,
  className,
}: {
  children: React.ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-h-dvh bg-background text-foreground", className)}>
      <TopNav title={title} />
      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr]">
        <aside className="hidden border-r border-border/60 bg-muted/30 md:block">
          <nav className="flex flex-col gap-1 p-3 text-sm">
            <NavItem href="/studio" icon={<Clapperboard className="h-4 w-4" />}>
              Studio
            </NavItem>
            <NavItem href="/library" icon={<FileVideo className="h-4 w-4" />}>
              Library
            </NavItem>
            <NavItem href="/settings" icon={<Settings className="h-4 w-4" />}>
              Settings
            </NavItem>
          </nav>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}

function NavItem({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-foreground/80 hover:border-border hover:bg-muted/50 hover:text-foreground"
    >
      {icon}
      <span className="font-medium">{children}</span>
    </Link>
  );
}


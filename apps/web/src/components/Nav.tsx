"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Nav({ name, accent, ask }: { name: string; accent: string; ask: string }) {
  const path = usePathname();
  // The admin area has no student navigation: staff manage everything from the admin tabs.
  if (path.startsWith("/admin")) {
    return (
      <nav>
        <div className="w">
          <Link className="brand" href="/">{name}<span>{accent}</span></Link>
        </div>
      </nav>
    );
  }
  const links = [["/", "Home"], ["/ask", "Ask " + ask], ["/documents", "Documents"], ["/enrollment", "Enrollment"], ["/policies", "Policies"], ["/program", "Program"]];
  return (
    <nav>
      <div className="w">
        <Link className="brand" href="/">{name}<span>{accent}</span></Link>
        <div className="nt">
          {links.map(([href, label]) => (
            <Link key={href} href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}>{label}</Link>
          ))}
        </div>
      </div>
    </nav>
  );
}

"use client";

import { usePathname } from "next/navigation";

/**
 * Wraps the public website's header and footer. The internal inventory app lives under /inventory
 * and has its own navigation, so the marketing header, footer and WhatsApp button are hidden there.
 */
export function SiteChrome({
  header,
  footer,
  children,
}: {
  header: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const inInventory = usePathname().startsWith("/inventory");
  return (
    <>
      {!inInventory && header}
      <main id="main">{children}</main>
      {!inInventory && footer}
    </>
  );
}

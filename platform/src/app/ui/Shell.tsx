import Link from "next/link";
import { fontClasses } from "./fonts";
// Types.
//
import type { ReactNode } from "react";
// Functions.
//
/** The page frame shared by the front door, the demo page and the admin app:
 * a full-width navy bar, then the page on the theme's background. */
export const Shell = ({ nav, children, hero }: { nav?: ReactNode; children: ReactNode; hero?: ReactNode }) => (
  <div className={`admin-page ${fontClasses}`}>
    <header className="admin-bar">
      <div className="admin-bar__inner">
        <Link href="/" className="brand" aria-label="Precap home">
          <span className="brand__mark" aria-hidden="true" />
          <span>
            Pre<em>cap</em>
          </span>
        </Link>
        {nav ? <div className="admin-bar__nav">{nav}</div> : null}
      </div>
    </header>
    {hero}
    <div className="admin">
      <main>{children}</main>
    </div>
  </div>
);

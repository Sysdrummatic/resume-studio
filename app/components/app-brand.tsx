"use client";

import Link from "./localized-link";
import type { ReactNode } from "react";

function BrandLogo() {
  // eslint-disable-next-line @next/next/no-img-element -- the same vector at every resolution
  return <img src="/images/brand.svg" alt="" width="56" height="56" />;
}

type Props = {
  href?: string | null;
  logo?: ReactNode;
  name?: string;
};

export default function AppBrand({ href = "/", logo = <BrandLogo />, name = "OpenCiVera" }: Props) {
  const content = (
    <>
      {logo ? <span className="app-brand__logo" aria-hidden>{logo}</span> : null}
      <span className="app-brand__name">{name}</span>
    </>
  );
  return href === null ? (
    <div className="app-brand" aria-label={name}>{content}</div>
  ) : (
    <Link className="app-brand" href={href} aria-label={name}>{content}</Link>
  );
}

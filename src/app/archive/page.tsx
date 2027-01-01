import { redirect } from "next/navigation";

interface ArchiveRedirectProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    year?: string | string[];
    month?: string | string[];
  }>;
}

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

export default async function ArchiveRedirectPage({
  searchParams,
}: ArchiveRedirectProps) {
  const sp = await searchParams;
  const params = new URLSearchParams();
  const q = firstParam(sp.q);
  const category = firstParam(sp.category);
  const tag = firstParam(sp.tag);
  const year = firstParam(sp.year);
  const month = firstParam(sp.month);

  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (tag) params.set("tag", tag);
  if (year) params.set("year", year);
  if (month) params.set("month", month);

  const qs = params.toString();
  redirect(qs ? `/study?${qs}` : "/study");
}

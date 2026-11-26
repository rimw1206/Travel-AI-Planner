import { redirect } from "next/navigation";

export default function PlannerRedirectPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined };
}) {
  const city = searchParams?.city || searchParams?.destination;
  if (city && typeof city === "string") {
    redirect(`/?city=${encodeURIComponent(city)}`);
  }
  redirect("/");
}

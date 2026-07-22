import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";

export default async function Home() {
  const actor = await getCurrentActor();
  redirect(actor ? "/dashboard" : "/login");
}

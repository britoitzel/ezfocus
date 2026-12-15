import { z } from "zod";
import { processMaterial } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

// The outcome is saved on the material, and the page reads it from there.
export async function POST(_: Request, { params }: RouteContext<"/api/materials/[id]/process">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return Response.json({ error: "Please log in again." }, { status: 401 });

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "We couldn't find that material." }, { status: 404 });
  }

  try {
    return Response.json({ started: await processMaterial(supabase, id) });
  } catch (error) {
    console.error("Processing material failed", error);
    return Response.json({ error: "Something didn't work. Please try again." }, { status: 500 });
  }
}

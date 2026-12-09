import { ShieldX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shown when a signed-in user opens a page their role can't use. */
export function Forbidden() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <p className="text-sm font-semibold text-primary">403</p>
      <div className="my-4 flex size-12 items-center justify-center rounded-full bg-muted">
        <ShieldX className="size-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-muted-foreground">
        This area is for AuraFit administrators. If you think you should have access, contact the
        site owner.
      </p>
      <Button asChild className="mt-6">
        <Link href="/home">Back to home</Link>
      </Button>
    </div>
  );
}

"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { signOut } from "@/lib/api/auth";

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      // Nothing of this user's data stays in memory.
      queryClient.clear();
      router.replace("/login");
      router.refresh();
      toast.success("You're logged out");
    },
    onError: (error) => toast.error(error.message),
  });
}

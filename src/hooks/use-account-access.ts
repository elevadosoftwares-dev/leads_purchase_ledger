import { useQuery } from "@tanstack/react-query";
import { getCurrentUser } from "@/lib/auth.functions";

export function useAccountAccess() {
  return useQuery({
    queryKey: ["account-access"],
    queryFn: async () => {
      const user = await getCurrentUser();
      if (!user) throw new Error("Please sign in again.");
      return user;
    },
  });
}

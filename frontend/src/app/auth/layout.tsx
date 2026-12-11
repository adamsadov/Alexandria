import { ReactNode } from "react";
import { AuthStage } from "@/components/auth/AuthStage";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthStage>{children}</AuthStage>;
}

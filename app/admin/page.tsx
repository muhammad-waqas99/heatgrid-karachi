import { Admin } from "@/components/Staff";
import { Gate } from "@/components/Workspace";

export const metadata = { title: "Admin workspace" };

export default function AdminPage() {
  return (
    <Gate name="Admin">
      <Admin />
    </Gate>
  );
}

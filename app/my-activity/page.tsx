import { Activity } from "@/components/Community";
import { Gate } from "@/components/Workspace";

export const metadata = { title: "My activity" };

export default function ActivityPage() {
  return (
    <Gate name="Citizen">
      <Activity />
    </Gate>
  );
}

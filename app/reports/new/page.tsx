import { ReportForm } from "@/components/ReportForm";
import { Gate } from "@/components/Workspace";

export const metadata = { title: "Report a waste issue" };

export default function ReportFormPage() {
  return (
    <Gate name="Citizen">
      <ReportForm />
    </Gate>
  );
}

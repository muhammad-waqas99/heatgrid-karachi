import { Operator } from "@/components/Operator";
import "./stations.css";
import { Gate } from "@/components/Workspace";

export const metadata = { title: "Operator workspace" };

export default function OperatorPage() {
  return (
    <Gate name="Operator">
      <Operator />
    </Gate>
  );
}

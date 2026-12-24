import { ReportDetails } from "@/components/Community";

export const metadata = { title: "Report details" };

export default async function ReportDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportDetails id={id} />;
}

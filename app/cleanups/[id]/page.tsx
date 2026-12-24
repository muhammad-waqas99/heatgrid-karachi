import { EventDetails } from "@/components/Community";

export const metadata = { title: "Cleanup details" };

export default async function EventDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventDetails id={id} />;
}

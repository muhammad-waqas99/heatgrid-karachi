import { TripPlanner } from "@/components/TripPlanner";

export const metadata = { title: "Trip planner" };

export default function TripPlannerPage() {
  return <TripPlanner routingConfigured={Boolean(process.env.ORS_API_KEY?.trim())} />;
}

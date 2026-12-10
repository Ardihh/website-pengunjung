import { GreenhouseOverviewClient } from "@/components/GreenhouseOverviewClient";
import { fetchGreenhousesServer } from "@/lib/api";
import { loadSensorRanges } from "@/lib/sensor-ranges";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ data, error }, sensorRanges] = await Promise.all([
    fetchGreenhousesServer(),
    Promise.resolve(loadSensorRanges()),
  ]);

  return (
    <GreenhouseOverviewClient
      initialData={data}
      initialError={error}
      sensorRanges={sensorRanges}
    />
  );
}

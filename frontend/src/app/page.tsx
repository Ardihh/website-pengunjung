import { GreenhouseOverviewClient } from "@/components/GreenhouseOverviewClient";
import { fetchGreenhousesServer } from "@/lib/api";
import { getAvailablePortalImages } from "@/lib/images";
import { loadSensorRanges } from "@/lib/sensor-ranges";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ data, error }, sensorRanges, availableImages] = await Promise.all([
    fetchGreenhousesServer(),
    Promise.resolve(loadSensorRanges()),
    Promise.resolve(getAvailablePortalImages()),
  ]);

  return (
    <GreenhouseOverviewClient
      initialData={data}
      initialError={error}
      sensorRanges={sensorRanges}
      availableImages={availableImages}
    />
  );
}

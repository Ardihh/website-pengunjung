import {
  Activity,
  Droplets,
  FlaskConical,
  Gauge,
  Thermometer,
} from "lucide-react";

interface SensorIconProps {
  sensorKey: string;
  className?: string;
}

export function SensorIcon({
  sensorKey,
  className = "h-4 w-4",
}: SensorIconProps) {
  switch (sensorKey) {
    case "suhu_air":
      return <Thermometer className={className} aria-hidden="true" />;
    case "ph_air":
      return <FlaskConical className={className} aria-hidden="true" />;
    case "tds":
      return <Droplets className={className} aria-hidden="true" />;
    case "level_tandon":
      return <Gauge className={className} aria-hidden="true" />;
    default:
      return <Activity className={className} aria-hidden="true" />;
  }
}

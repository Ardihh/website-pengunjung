/** Representasi data sensor terkurasi dari backend gateway (tanpa entity_id mentah). */
export interface SensorReading {
  key: string;
  label: string;
  value: number | string | null;
  unit: string | null;
  formatted_value: string;
  available: boolean;
  last_updated: string | null;
}

/** Ringkasan dan detail satu greenhouse dari endpoint `/api/greenhouses`. */
export interface GreenhouseStatus {
  id: string;
  name: string;
  location: string;
  camera_stream: string;
  online: boolean;
  last_updated: string | null;
  sensors: Record<string, SensorReading>;
}

/** Respons daftar seluruh greenhouse dari `GET /api/greenhouses`. */
export interface GreenhouseListResponse {
  greenhouses: GreenhouseStatus[];
  total: number;
  cache_ttl_seconds: number;
  last_cache_refresh: string | null;
}

/** Status stream kamera terkurasi dari `/api/cameras/{gh_id}/status`. */
export interface CameraStatusResponse {
  gh_id: string;
  stream: string;
  online: boolean;
  has_active_source: boolean;
  go2rtc_reachable: boolean;
  detail: string;
}

/** Respons SDP answer WebRTC dari `/api/cameras/{gh_id}/webrtc`. */
export interface WebRTCAnswerResponse {
  type: "answer";
  sdp: string;
}

/** Respons endpoint `/api/chat` untuk widget Tanya Kebun. */
export interface ChatResponse {
  session_id: string;
  guardrail_config: "A" | "B" | "C" | "D" | "E";
  response: string;
  blocked: boolean;
  blocked_by_layer: string | null;
  tool_calls: Array<Record<string, unknown>>;
  latency_total_ms: number;
  latency_per_layer_ms?: Record<string, number>;
  llm_provider: string;
  llm_model: string;
}

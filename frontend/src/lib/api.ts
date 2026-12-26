export const SESSION_EXPIRED = "modelmind:session-expired";
export const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";

export async function request<T>(path: string, body?: FormData, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(
      api + path,
      body
        ? { method: "POST", credentials: "include", body, signal }
        : { credentials: "include", signal }
    );
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Could not reach ${api}. Check the API service and its WEB_ORIGIN setting.`);
    }
    throw error;
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw new Error(typeof payload?.detail === "string" ? payload.detail : "Request failed.");
  }
  return payload as T;
}

export function uploadWithProgress<T>(
  path: string,
  body: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", api + path);
    xhr.withCredentials = true;

    const handleAbort = () => {
      xhr.abort();
      reject(new DOMException("Upload cancelled.", "AbortError"));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException("Upload cancelled.", "AbortError"));
        return;
      }
      signal.addEventListener("abort", handleAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", handleAbort);
      let payload: unknown = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(payload as T);
      } else {
        if (xhr.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED));
        const detail =
          payload && typeof payload === "object" && "detail" in payload && typeof (payload as { detail: unknown }).detail === "string"
            ? (payload as { detail: string }).detail
            : "Request failed.";
        reject(new Error(detail));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", handleAbort);
      reject(new Error("Network error while reaching the ModelMind API."));
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", handleAbort);
      reject(new DOMException("Upload cancelled.", "AbortError"));
    };

    xhr.send(body);
  });
}

export async function checkHealth(): Promise<{ status: string; citus?: boolean }> {
  return request<{ status: string; citus?: boolean }>("/health");
}

export async function deleteExperiment(id: string): Promise<{ deleted: string; removed_artifacts: string[] }> {
  const response = await fetch(api + "/experiments/" + encodeURIComponent(id), {
    method: "DELETE",
    credentials: "include",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw new Error(typeof payload?.detail === "string" ? payload.detail : "Failed to delete experiment.");
  }
  return payload as { deleted: string; removed_artifacts: string[] };
}

export async function deleteDataset(id: string): Promise<{ deleted: string }> {
  const response = await fetch(api + "/datasets/" + encodeURIComponent(id), {
    method: "DELETE",
    credentials: "include",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw new Error(typeof payload?.detail === "string" ? payload.detail : "Failed to delete dataset.");
  }
  return payload as { deleted: string };
}

export type JobStatus = {
  id: string;
  status: "pending" | "queued" | "running" | "completed" | "failed" | "cancelled";
  progress_percent: number;
  current_trial: number;
  total_trials: number;
  current_model?: string | null;
  best_utility?: number | null;
  failure_reason?: string | null;
  worker_id?: string | null;
  cancel_requested?: boolean;
  trials?: Trial[];
  report?: Report | null;
};

export async function getExperimentStatus(id: string, signal?: AbortSignal): Promise<JobStatus> {
  return request<JobStatus>("/experiments/" + encodeURIComponent(id) + "/status", undefined, signal);
}

export async function cancelExperiment(id: string): Promise<{ id: string; status: string; cancel_requested: boolean }> {
  return request<{ id: string; status: string; cancel_requested: boolean }>(
    "/experiments/" + encodeURIComponent(id) + "/cancel",
    new FormData()
  );
}

export type Profile = {
  rows: number;
  duplicates: number;
  columns: { name: string; dtype: string; missing: number }[];
};

export type Recommendation = {
  task: string;
  metric: string;
  metrics: string[];
  counts: Record<string, number>;
  imbalanced: boolean;
  numeric?: string[];
  categorical?: string[];
};

export type Trial = {
  trial: number;
  family?: number;
  model: string;
  utility: number;
  seconds: number;
  validation: Record<string, unknown>;
  parameters: Record<string, unknown>;
  reason: string;
};

export type Report = {
  dataset_name?: string | null;
  experiment_name?: string | null;
  created_at?: string;
  id: string;
  stop_reason?: string;
  process_cpu_seconds?: number;
  sampled_rss_mib?: number;
  defaults?: Record<string, unknown>;
  versions?: Record<string, string>;
  target: string;
  profile: Recommendation;
  metric: string;
  trials: Trial[];
  test: Record<string, unknown>;
  splits: number[];
  elapsed: number;
  feature_importance: [string, number][];
  learned_parameters: Record<string, unknown>;
  options: {
    task?: string;
    strategy: string;
    metric?: string;
    patience?: number;
    trials?: number;
    seconds?: number;
    cost_weight: number;
  };
};

export const format = (value: unknown) =>
  typeof value === "number" ? (Number.isInteger(value) ? String(value) : value.toFixed(4)) : String(value ?? "");



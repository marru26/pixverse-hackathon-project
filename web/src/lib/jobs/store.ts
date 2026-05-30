type JobEvent =
  | { type: "status"; status: ClipJobStatus }
  | { type: "log"; message: string }
  | { type: "result"; result: ClipJobResult }
  | { type: "error"; error: string };

export type ClipJobStatus = {
  state:
    | "queued"
    | "fetching_metadata"
    | "analyzing"
    | "downloading"
    | "clipping"
    | "transcribing"
    | "done"
    | "error";
  progress?: number;
  message?: string;
};

export type ClipJobResult = {
  videoTitle?: string;
  timestamps?: Array<{ start: number; end: number; reason?: string }>;
  clips?: Array<{
    filePath: string;
    start: number;
    end: number;
    title?: string;
    subtitleVttPath?: string;
    subtitleJsonPath?: string;
    subtitleAssPath?: string;
  }>;
};

export type ClipJob = {
  id: string;
  createdAt: number;
  status: ClipJobStatus;
  logs: string[];
  result?: ClipJobResult;
  error?: string;
};

type Subscriber = (event: JobEvent) => void;

class JobStore {
  private jobs = new Map<string, ClipJob>();
  private subs = new Map<string, Set<Subscriber>>();

  getJob(id: string) {
    return this.jobs.get(id);
  }

  createJob(): ClipJob {
    const id = crypto.randomUUID();
    const job: ClipJob = {
      id,
      createdAt: Date.now(),
      status: { state: "queued" },
      logs: [],
    };
    this.jobs.set(id, job);
    return job;
  }

  subscribe(id: string, cb: Subscriber) {
    const set = this.subs.get(id) ?? new Set<Subscriber>();
    set.add(cb);
    this.subs.set(id, set);
    return () => {
      const current = this.subs.get(id);
      if (!current) return;
      current.delete(cb);
      if (current.size === 0) this.subs.delete(id);
    };
  }

  private emit(id: string, event: JobEvent) {
    const set = this.subs.get(id);
    if (!set) return;
    for (const cb of set) cb(event);
  }

  setStatus(id: string, status: ClipJobStatus) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.status = status;
    this.emit(id, { type: "status", status });
  }

  log(id: string, message: string) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.logs.push(message);
    if (job.logs.length > 500) job.logs.shift();
    this.emit(id, { type: "log", message });
  }

  setResult(id: string, result: ClipJobResult) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.result = result;
    this.emit(id, { type: "result", result });
  }

  setError(id: string, error: string) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.error = error;
    job.status = { state: "error", message: error };
    this.emit(id, { type: "error", error });
    this.emit(id, { type: "status", status: job.status });
  }
}

declare global {
  var __clipJobStore: JobStore | undefined;
}

export const jobStore = globalThis.__clipJobStore ?? new JobStore();
globalThis.__clipJobStore = jobStore;


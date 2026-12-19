export type Project = {
  _count?: { deployments: number };
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
};
export type Prediction = {
  id: string;
  riskScore: number;
  successProbability: number;
  category: string;
  modelVersion: string;
  trainingData: string;
};
export type Findings = {
  summary: string;
  rootCause: string;
  possibleCauses: string[];
  fixes: string[];
  evidence: string[];
  severity: string;
  mode: string;
  model: string;
  errors: number;
  warnings: number;
};
export type Analysis = {
  id: string;
  status: string;
  error: string | null;
  result: Findings | null;
  prediction: Prediction | null;
  updatedAt: string;
};
export type Deployment = {
  id: string;
  environment: string;
  status: string;
  createdAt: string;
  projectId: string;
  project: { id: string; name: string };
  logFile: null | {
    originalName: string;
    fileSize: number;
    createdAt: string;
    analysis: Analysis | null;
  };
};
export type Report = {
  id: string;
  title: string;
  deploymentId: string;
  createdAt: string;
};
export type Dashboard = {
  projects: number;
  deployments: number;
  successful: number;
  failed: number;
  pending: number;
  inProgress: number;
  daily: { date: string; success: number; failed: number }[];
  recent: Deployment[];
  logs: { id: string; originalName: string; deploymentId: string }[];
  analyses: {
    id: string;
    status: string;
    logFile: { originalName: string; deploymentId: string };
  }[];
  predictions: { category: string; count: number }[];
};
export type User = { id: string; name: string; email: string };
export type Answer = {
  answer: string;
  mode: string;
  supported: boolean;
  embedding: string;
  sources: {
    source: number;
    title: string;
    chunk: number;
    text: string;
    revision: string;
  }[];
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function call<T>(
  route: string,
  method = "GET",
  input?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const form = input instanceof FormData;
  const res = await fetch("/api/gateway" + route, {
    method,
    signal,
    cache: "no-store",
    headers: input && !form ? { "Content-Type": "application/json" } : {},
    body: input ? (form ? input : JSON.stringify(input)) : undefined,
  });
  if (!res.ok) {
    const info = await res.json().catch(() => ({}));
    throw new ApiError(
      [info.message || "Request failed"].flat().join(". "),
      res.status,
    );
  }
  return res.json() as Promise<T>;
}
export const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const percent = (value: number) => (100 * value).toFixed(1) + "%";
export const statuses = ["PENDING", "IN_PROGRESS", "SUCCESS", "FAILED"];

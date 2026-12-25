import type { ApiErrorCode, ApiErrorPayload } from '../types/domain';

export class SolvioApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: ApiErrorPayload['details'];
  readonly requestId?: string;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'SolvioApiError';
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
    this.requestId = payload.requestId;
  }
}

export interface ErrorRecoveryGuidance {
  title: string;
  description: string;
  recoveryActionLabel?: string;
  requiresReauth?: boolean;
  requiresCaseRefresh?: boolean;
}

const ERROR_GUIDANCE_MAP: Partial<Record<ApiErrorCode, ErrorRecoveryGuidance>> & { INTERNAL_ERROR: ErrorRecoveryGuidance } = {
  VALIDATION_ERROR: {
    title: 'Invalid input',
    description: 'Check the highlighted fields and make sure their values meet the requirements.',
  },
  UNAUTHENTICATED: {
    title: 'Sign-in required',
    description: 'Sign in as Customer Service or Supervisor to access the workspace.',
    recoveryActionLabel: 'Go to sign in',
    requiresReauth: true,
  },
  TOKEN_EXPIRED: {
    title: 'Session expired',
    description: 'Your session has expired. Sign in again to continue.',
    recoveryActionLabel: 'Sign in again',
    requiresReauth: true,
  },
  FORBIDDEN_ROLE: {
    title: 'Access denied',
    description: 'Only supervisors can perform this action. Contact your supervisor for approval or completion.',
  },
  NOT_FOUND: {
    title: 'Record not found',
    description: 'The requested case, order, proposal, or evidence file is unavailable or has been deleted.',
  },
  ACTIVE_RUN_EXISTS: {
    title: 'KITO investigation in progress',
    description: 'This case already has an active investigation. The workspace will refresh its status.',
    recoveryActionLabel: 'Refresh investigation status',
    requiresCaseRefresh: true,
  },
  CASE_INVALID_STATE: {
    title: 'Action not allowed in the current case status',
    description: 'Another user or process changed the case status. Refresh the case to see the latest status.',
    recoveryActionLabel: 'Refresh case',
    requiresCaseRefresh: true,
  },
  PROPOSAL_STALE: {
    title: 'Proposal is out of date',
    description: 'Stock or technician availability changed after this proposal was created. The case returned to OPEN so Customer Service can start a new investigation.',
    recoveryActionLabel: 'Refresh and start a new investigation',
    requiresCaseRefresh: true,
  },
  INSUFFICIENT_STOCK: {
    title: 'Insufficient warehouse stock',
    description: 'The selected warehouse no longer has enough parts. Start a new investigation to look for alternatives.',
    recoveryActionLabel: 'Refresh case',
    requiresCaseRefresh: true,
  },
  SLOT_UNAVAILABLE: {
    title: 'Technician slot unavailable',
    description: 'The proposed technician slot is no longer available. Start a new investigation to find another slot.',
    recoveryActionLabel: 'Refresh case',
    requiresCaseRefresh: true,
  },
  UPLOAD_TOO_LARGE: {
    title: 'File too large',
    description: 'Evidence files must be 10 MB or smaller. Compress the image or choose a smaller file.',
  },
  UNSUPPORTED_MEDIA: {
    title: 'Unsupported file format',
    description: 'Use a JPEG, PNG, or WebP image for evidence.',
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    description: 'The request limit has been reached. Wait a few seconds before trying again.',
  },
  AGENT_DISPATCH_FAILED: {
    title: 'Could not start KITO',
    description: 'KITO could not start the investigation. The case status has not changed; you can try again.',
    recoveryActionLabel: 'Try again',
  },
  INTERNAL_ERROR: {
    title: 'Something went wrong',
    description: 'The service encountered an internal error. Refresh the page or try again shortly.',
  },
};

export function getErrorGuidance(error: unknown): ErrorRecoveryGuidance & {
  code: ApiErrorCode;
  serverMessage?: string;
} {
  if (error instanceof SolvioApiError) {
    const base = ERROR_GUIDANCE_MAP[error.code] ?? ERROR_GUIDANCE_MAP.INTERNAL_ERROR;
    return {
      ...base,
      code: error.code,
      serverMessage: error.message,
    };
  }
  return {
    ...ERROR_GUIDANCE_MAP.INTERNAL_ERROR,
    code: 'INTERNAL_ERROR',
    serverMessage: error instanceof Error ? error.message : 'Unknown error.',
  };
}

import { SolvioApiError } from './errors';
import { readStoredEvidenceImage, validateEvidenceImage } from './evidenceImage';
import {
  createSeedCases,
  DEMO_ACCOUNTS,
  SEED_EVIDENCE_SVG_DATA,
  SEED_ORDERS,
} from './mockData';
import type {
  AgentRun,
  ApiErrorCode,
  AuthSession,
  CaseDetail,
  CaseListItem,
  CaseListQuery,
  CreateCaseInput,
  EvidenceItem,
  EvidenceType,
  OrderDetail,
  OrderSummary,
  PaginatedResponse,
  ResolutionAction,
  ResolutionProposal,
  TimelineEvent,
} from '../types/domain';

const STORAGE_KEY = 'solvio_mock_db_v1';
const EVIDENCE_BLOB_PREFIX = 'solvio_mock_ev_blob_';

export interface MockSimulationFlags {
  forceNextApproveStale: boolean;
  forceNextRunError: ApiErrorCode | null;
  forceNextOutcome: 'AUTO' | 'EVIDENCE_REQUEST' | 'MANUAL_REVIEW';
}

interface MockDatabase {
  cases: CaseDetail[];
  simulation: MockSimulationFlags;
}

const memoryEvidenceBlobs = new Map<string, Blob>();

function buildSvgEvidenceBlob(title: string, subtitle: string, accent: string): Blob {
  const safeTitle = title.replace(/[<>&"]/g, '');
  const safeSub = subtitle.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="520" viewBox="0 0 840 520">
    <rect width="840" height="520" fill="#F1EFEA"/>
    <rect x="28" y="28" width="784" height="464" rx="8" fill="#FFFFFF" stroke="#C9C5BC" stroke-width="2"/>
    <rect x="28" y="28" width="784" height="56" rx="8" fill="#181C20"/>
    <text x="52" y="63" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="#F6E8D5">SOLVIO / SAMPLE EVIDENCE</text>
    <rect x="52" y="114" width="736" height="250" rx="6" fill="#F7F6F3" stroke="#E2E0DA" stroke-width="2"/>
    <circle cx="240" cy="239" r="64" fill="#F6E8D5" stroke="#1E242B" stroke-width="3"/>
    <path d="M210 239 L270 239 M240 209 L240 269" stroke="${accent}" stroke-width="6" stroke-linecap="round"/>
    <rect x="340" y="175" width="405" height="128" rx="6" fill="#FFFFFF" stroke="#D5D2CA" stroke-width="1.5"/>
    <text x="364" y="218" font-family="system-ui, sans-serif" font-size="20" font-weight="700" fill="${accent}">${safeTitle}</text>
    <text x="364" y="254" font-family="system-ui, sans-serif" font-size="16" fill="#4B5563">${safeSub}</text>
    <text x="364" y="284" font-family="system-ui, sans-serif" font-size="13" fill="#6B7280">Demo illustration, not a customer photo.</text>
  </svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

function loadDb(): MockDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDatabase;
      if (Array.isArray(parsed.cases)) {
        return {
          cases: parsed.cases,
          simulation: parsed.simulation ?? {
            forceNextApproveStale: false,
            forceNextRunError: null,
            forceNextOutcome: 'AUTO',
          },
        };
      }
    }
  } catch {
    // Fallback to fresh seed
  }
  const fresh: MockDatabase = {
    cases: createSeedCases(),
    simulation: {
      forceNextApproveStale: false,
      forceNextRunError: null,
      forceNextOutcome: 'AUTO',
    },
  };
  saveDb(fresh);
  return fresh;
}

function saveDb(db: MockDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in restricted mode
  }
}

function delay(ms = 220): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function toListItem(c: CaseDetail): CaseListItem {
  const item = c.order.items.find((i) => i.id === c.orderItemId) ?? c.order.items[0];
  return {
    id: c.id,
    caseNumber: c.caseNumber,
    orderId: c.order.id,
    orderNumber: c.order.orderNumber,
    customerCompany: c.order.customerCompany,
    productName: item?.productName ?? c.affectedProduct.productName,
    productSku: item?.sku ?? c.affectedProduct.sku,
    componentId: c.component?.id ?? null,
    componentCode: c.component?.code ?? null,
    componentName: c.component?.name ?? null,
    caseType: c.caseType,
    status: c.status,
    affectedQuantity: c.affectedQuantity,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function pushTimeline(c: CaseDetail, event: Omit<TimelineEvent, 'id' | 'caseId'>): void {
  c.timeline.push({
    id: makeId('evt'),
    caseId: c.id,
    ...event,
  });
}

function requireAuth(session: AuthSession | null): AuthSession {
  if (!session) {
    throw new SolvioApiError(401, {
      code: 'UNAUTHENTICATED',
      message: 'Authentication token is missing.',
    });
  }
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    throw new SolvioApiError(401, {
      code: 'TOKEN_EXPIRED',
      message: 'The session token has expired.',
    });
  }
  return session;
}

function requireSupervisor(session: AuthSession): void {
  if (session.user.role !== 'SUPERVISOR') {
    throw new SolvioApiError(403, {
      code: 'FORBIDDEN_ROLE',
      message: 'Only supervisors can perform this action.',
    });
  }
}

export const mockEngine = {
  getSimulationFlags(): MockSimulationFlags {
    return loadDb().simulation;
  },

  setSimulationFlags(patch: Partial<MockSimulationFlags>): MockSimulationFlags {
    const db = loadDb();
    db.simulation = { ...db.simulation, ...patch };
    saveDb(db);
    return db.simulation;
  },

  resetDemoData(): void {
    localStorage.removeItem(STORAGE_KEY);
    memoryEvidenceBlobs.clear();
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(EVIDENCE_BLOB_PREFIX)) sessionStorage.removeItem(key);
    }
    loadDb();
  },

  async login(email: string, password: string): Promise<AuthSession> {
    await delay(260);
    const normalized = email.trim().toLowerCase();
    const match = DEMO_ACCOUNTS.find((a) => a.user.email === normalized);
    if (!match || password !== match.password) {
      throw new SolvioApiError(401, {
        code: 'UNAUTHENTICATED',
        message: 'Incorrect email or password.',
      });
    }
    return {
      accessToken: `mock_tok_${match.user.id}_${Date.now()}`,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 8).toISOString(),
      user: match.user,
    };
  },

  async searchOrders(session: AuthSession | null, query: string): Promise<OrderSummary[]> {
    requireAuth(session);
    await delay(180);
    const q = query.trim().toLowerCase();
    const filtered = SEED_ORDERS.filter((o) => {
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerCompany.toLowerCase().includes(q) ||
        o.contactName.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q) ||
        o.items.some(
          (it) =>
            it.productName.toLowerCase().includes(q) ||
            it.sku.toLowerCase().includes(q)
        )
      );
    });

    return filtered.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerCompany: o.customerCompany,
      contactName: o.contactName,
      city: o.city,
      orderDate: o.orderDate,
      itemCount: o.items.length,
      primaryProductName: o.items[0]?.productName ?? '-',
    }));
  },

  async getOrderDetail(session: AuthSession | null, orderId: string): Promise<OrderDetail> {
    requireAuth(session);
    await delay(140);
    const found = SEED_ORDERS.find((o) => o.id === orderId);
    if (!found) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: `Order ${orderId} not found.`,
      });
    }
    return structuredClone(found);
  },

  async listCases(
    session: AuthSession | null,
    query: CaseListQuery
  ): Promise<PaginatedResponse<CaseListItem>> {
    requireAuth(session);
    await delay(200);
    const db = loadDb();
    const q = (query.q ?? '').trim().toLowerCase();
    let list = db.cases.map(toListItem);

    if (query.status) {
      list = list.filter((c) => c.status === query.status);
    }
    if (query.caseType) {
      list = list.filter((c) => c.caseType === query.caseType);
    }
    if (q) {
      list = list.filter(
        (c) =>
          c.caseNumber.toLowerCase().includes(q) ||
          c.orderNumber.toLowerCase().includes(q) ||
          c.customerCompany.toLowerCase().includes(q) ||
          c.productName.toLowerCase().includes(q) ||
          (c.componentName ?? '').toLowerCase().includes(q) ||
          (c.componentCode ?? '').toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.max(1, query.limit ?? 10);
    const totalItems = list.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;

    return {
      items: list.slice(start, start + limit),
      page: safePage,
      limit,
      totalItems,
      totalPages,
    };
  },

  async createCase(session: AuthSession | null, input: CreateCaseInput): Promise<CaseDetail> {
    const auth = requireAuth(session);
    await delay(250);

    if (!input.orderId || !input.orderItemId) {
      throw new SolvioApiError(400, {
        code: 'VALIDATION_ERROR',
        message: 'Select an order and an order item.',
      });
    }
    if (!Number.isInteger(input.affectedQuantity) || input.affectedQuantity < 1) {
      throw new SolvioApiError(400, {
        code: 'VALIDATION_ERROR',
        message: 'The affected quantity must be at least 1.',
      });
    }
    const descLen = input.description.trim().length;
    if (descLen < 5 || descLen > 2000) {
      throw new SolvioApiError(400, {
        code: 'VALIDATION_ERROR',
        message: 'The issue description must be 5–2,000 characters.',
      });
    }

    const order = SEED_ORDERS.find((o) => o.id === input.orderId);
    if (!order) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'The selected order was not found.',
      });
    }
    const orderItem = order.items.find((i) => i.id === input.orderItemId);
    if (!orderItem) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'The item was not found in this order.',
      });
    }

    const component = input.componentId
      ? orderItem.bomComponents.find((b) => b.id === input.componentId) ?? null
      : null;

    if (input.componentId && !component) {
      throw new SolvioApiError(400, {
        code: 'VALIDATION_ERROR',
        message: 'This part is not in the selected item’s bill of materials.',
      });
    }

    const db = loadDb();
    const nextNum = 105 + db.cases.length;
    const timestamp = nowIso();
    const newCase: CaseDetail = {
      id: makeId('case'),
      caseNumber: `CASE-2026-0${nextNum}`,
      caseType: input.caseType,
      status: 'OPEN',
      order: structuredClone(order),
      orderItemId: orderItem.id,
      affectedProduct: {
        sku: orderItem.sku,
        productName: orderItem.productName,
        variant: orderItem.variant,
      },
      component: component ? structuredClone(component) : null,
      affectedQuantity: input.affectedQuantity,
      description: input.description.trim(),
      requestedEvidenceType: null,
      evidenceRequestNote: null,
      activeRun: null,
      latestRun: null,
      evidences: [],
      proposal: null,
      resolutionAction: null,
      timeline: [],
      createdByEmail: auth.user.email,
      createdAt: timestamp,
      updatedAt: timestamp,
      closedAt: null,
    };

    pushTimeline(newCase, {
      category: 'CASE_EVENT',
      eventType: 'CASE_CREATED',
      title: 'Case opened by Customer Service',
      detail: component
        ? `Part ${component.code} (${component.name}); quantity: ${input.affectedQuantity}.`
        : 'No part selected. KITO can identify it from the bill of materials.',
      actorLabel: `${auth.user.fullName} (CS)`,
      occurredAt: timestamp,
    });

    db.cases.unshift(newCase);
    saveDb(db);
    return structuredClone(newCase);
  },

  async getCaseDetail(session: AuthSession | null, caseId: string): Promise<CaseDetail> {
    requireAuth(session);
    await delay(140);
    const db = loadDb();
    const found = db.cases.find((c) => c.id === caseId);
    if (!found) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: `Case ${caseId} not found.`,
      });
    }
    return structuredClone(found);
  },

  async uploadEvidence(
    session: AuthSession | null,
    caseId: string,
    file: File,
    evidenceType: EvidenceType,
    note: string
  ): Promise<EvidenceItem> {
    const auth = requireAuth(session);
    await delay(280);
    await validateEvidenceImage(file);

    const db = loadDb();
    const target = db.cases.find((c) => c.id === caseId);
    if (!target) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Case not found.',
      });
    }
    if (target.status === 'CLOSED') {
      throw new SolvioApiError(409, { code: 'CASE_INVALID_STATE', message: 'You cannot add evidence to a closed case.' });
    }

    const evId = makeId('ev');
    const timestamp = nowIso();
    const item: EvidenceItem = {
      id: evId,
      caseId,
      evidenceType,
      fileName: file.name,
      mimeType: file.type as EvidenceItem['mimeType'],
      sizeBytes: file.size,
      note: note.trim() || null,
      uploadedByEmail: auth.user.email,
      uploadedAt: timestamp,
    };

    memoryEvidenceBlobs.set(evId, file);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          try {
            sessionStorage.setItem(`${EVIDENCE_BLOB_PREFIX}${evId}`, reader.result);
          } catch {
            // Ignore quota issues
          }
        }
      };
      reader.readAsDataURL(file);
    } catch {
      // Fallback to in-memory blob only
    }

    target.evidences.push(item);
    target.updatedAt = timestamp;

    pushTimeline(target, {
      category: 'CASE_EVENT',
      eventType: 'EVIDENCE_UPLOADED',
      title: `Evidence uploaded: ${evidenceType}`,
      detail: `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)${item.note ? `: ${item.note}` : ''}`,
      actorLabel: `${auth.user.fullName}`,
      occurredAt: timestamp,
    });

    if (target.status === 'WAITING_FOR_EVIDENCE') {
      target.status = 'OPEN';
      target.requestedEvidenceType = null;
      target.evidenceRequestNote = null;
      pushTimeline(target, {
        category: 'CASE_EVENT',
        eventType: 'CASE_READY_FOR_REINVESTIGATION',
        title: 'Case reopened after evidence was received',
        detail: 'Customer Service can start a new KITO investigation to review the latest evidence.',
        actorLabel: 'Workspace system',
        occurredAt: new Date(Date.now() + 10).toISOString(),
      });
    }

    saveDb(db);
    return structuredClone(item);
  },

  async fetchEvidenceBlob(
    session: AuthSession | null,
    caseId: string,
    evidenceId: string
  ): Promise<Blob> {
    requireAuth(session);
    await delay(120);

    const db = loadDb();
    const c = db.cases.find((x) => x.id === caseId);
    const ev = c?.evidences.find((x) => x.id === evidenceId);
    if (!ev) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Evidence file not found.',
      });
    }
    if (Object.prototype.hasOwnProperty.call(SEED_EVIDENCE_SVG_DATA, evidenceId)) {
      const seed = SEED_EVIDENCE_SVG_DATA[evidenceId];
      return buildSvgEvidenceBlob(seed.label, seed.sublabel, seed.accent);
    }
    const inMemory = memoryEvidenceBlobs.get(evidenceId);
    if (inMemory) return inMemory;

    const stored = sessionStorage.getItem(`${EVIDENCE_BLOB_PREFIX}${evidenceId}`);
    const image = stored && await readStoredEvidenceImage(stored, ev.mimeType, ev.sizeBytes);
    if (image) return image;
    throw new SolvioApiError(404, { code: 'NOT_FOUND', message: 'The original photo is unavailable in this demo session.' });
  },

  async startAgentRun(session: AuthSession | null, caseId: string): Promise<AgentRun> {
    const auth = requireAuth(session);
    await delay(240);
    const db = loadDb();

    if (db.simulation.forceNextRunError) {
      const errCode = db.simulation.forceNextRunError;
      db.simulation.forceNextRunError = null;
      saveDb(db);
      throw new SolvioApiError(errCode === 'RATE_LIMITED' ? 429 : 502, {
        code: errCode,
        message: `Simulated ${errCode} error while starting the KITO investigation.`,
      });
    }

    const target = db.cases.find((c) => c.id === caseId);
    if (!target) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Case not found.',
      });
    }
    if (target.activeRun && (target.activeRun.status === 'QUEUED' || target.activeRun.status === 'RUNNING')) {
      throw new SolvioApiError(409, {
        code: 'ACTIVE_RUN_EXISTS',
        message: 'This case already has an active investigation.',
      });
    }
    if (target.status !== 'OPEN' && target.status !== 'NEEDS_MANUAL_REVIEW') {
      throw new SolvioApiError(409, {
        code: 'CASE_INVALID_STATE',
        message: `Investigations can start only for OPEN or NEEDS_MANUAL_REVIEW cases (current status: ${target.status}).`,
      });
    }

    const startedAt = nowIso();
    const run: AgentRun = {
      id: makeId('run'),
      caseId: target.id,
      status: 'QUEUED',
      currentStepLabel: 'KITO investigation queued',
      failureCode: null,
      failureMessage: null,
      startedAt,
      updatedAt: startedAt,
      finishedAt: null,
    };

    target.status = 'INVESTIGATING';
    target.activeRun = run;
    target.latestRun = run;
    target.updatedAt = startedAt;

    pushTimeline(target, {
      category: 'AGENT_EVENT',
      eventType: 'RUN_STARTED',
      title: `KITO investigation started (${run.id})`,
      detail: `Started by ${auth.user.fullName} (${auth.user.role === 'SUPERVISOR' ? 'Supervisor' : 'CS'}).`,
      actorLabel: 'KITO Agent',
      occurredAt: startedAt,
      metadata: { runId: run.id },
    });

    saveDb(db);
    return structuredClone(run);
  },

  async pollAgentRun(
    session: AuthSession | null,
    caseId: string,
    runId: string
  ): Promise<AgentRun> {
    requireAuth(session);
    await delay(180);
    const db = loadDb();
    const target = db.cases.find((c) => c.id === caseId);
    if (!target) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Case not found.',
      });
    }

    const run =
      target.activeRun?.id === runId
        ? target.activeRun
        : target.latestRun?.id === runId
          ? target.latestRun
          : null;

    if (!run) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Investigation run not found.',
      });
    }

    // Already terminal
    if (
      run.status === 'COMPLETED' ||
      run.status === 'NEEDS_INPUT' ||
      run.status === 'NEEDS_MANUAL_REVIEW' ||
      run.status === 'FAILED' ||
      run.status === 'CANCELLED'
    ) {
      return structuredClone(run);
    }

    const elapsedMs = Date.now() - new Date(run.startedAt).getTime();
    const now = nowIso();

    // Step progression based on elapsed time so polling feels authentic & deterministic
    if (run.status === 'QUEUED' && elapsedMs >= 650) {
      run.status = 'RUNNING';
      run.currentStepLabel = 'Checking the bill of materials and order history';
      run.updatedAt = now;
      pushTimeline(target, {
        category: 'AGENT_EVENT',
        eventType: 'TOOL_CALL_STARTED',
        title: 'Checking the order’s bill of materials',
        detail: `Running lookup_order_bom for ${target.order.orderNumber} (${target.affectedProduct.sku}).`,
        actorLabel: 'KITO Agent',
        occurredAt: now,
        metadata: { runId },
      });
      saveDb(db);
      return structuredClone(run);
    }

    if (run.status === 'RUNNING' && elapsedMs >= 1600 && elapsedMs < 2800) {
      const alreadyChecked = target.timeline.some(
        (e) => e.metadata?.runId === runId && e.eventType === 'TOOL_CALL_SUCCEEDED'
      );
      if (!alreadyChecked) {
        // Resolve missing component from BOM if null
        if (!target.component) {
          const item =
            target.order.items.find((i) => i.id === target.orderItemId) ??
            target.order.items[0];
          const matched =
            item.bomComponents.find((b) =>
              /kunci|lock|key/.test(target.description.toLowerCase())
                ? b.code.includes('LCK')
                : true
            ) ?? item.bomComponents[0];
          target.component = structuredClone(matched);
          pushTimeline(target, {
            category: 'AGENT_EVENT',
            eventType: 'FACT_IDENTIFIED',
            title: `BOM part identified: ${matched.code}`,
            detail: `KITO matched the reported issue to ${matched.name} (${matched.replaceability}).`,
            actorLabel: 'KITO Agent',
            occurredAt: now,
            metadata: { runId },
          });
        }

        run.currentStepLabel = 'Checking photo evidence, stock, and technician availability';
        run.updatedAt = now;
        pushTimeline(target, {
          category: 'AGENT_EVENT',
          eventType: 'TOOL_CALL_SUCCEEDED',
          title: 'Checked warehouse stock and service-area availability',
          detail: `Checked stock for ${target.component?.code ?? 'BOM'} and service slots in ${target.order.serviceArea}.`,
          actorLabel: 'KITO Agent',
          occurredAt: now,
          metadata: { runId },
        });
        saveDb(db);
      }
      return structuredClone(run);
    }

    if (run.status === 'RUNNING' && elapsedMs >= 2800) {
      const forcedOutcome = db.simulation.forceNextOutcome;
      db.simulation.forceNextOutcome = 'AUTO';

      const comp =
        target.component ??
        target.order.items[0].bomComponents[0];

      // Determine outcome: Evidence Request vs Manual Review vs Proposal
      const needsEvidence =
        forcedOutcome === 'EVIDENCE_REQUEST' ||
        (forcedOutcome === 'AUTO' &&
          target.caseType === 'DAMAGED_COMPONENT' &&
          !target.evidences.some(
            (ev) => ev.evidenceType === 'DAMAGE_PHOTO' || ev.evidenceType === 'COMPONENT_PHOTO'
          ));

      if (needsEvidence) {
        run.status = 'NEEDS_INPUT';
        run.currentStepLabel = 'Waiting for photo evidence from Customer Service';
        run.updatedAt = now;
        run.finishedAt = now;

        target.status = 'WAITING_FOR_EVIDENCE';
        target.requestedEvidenceType = 'DAMAGE_PHOTO';
        target.evidenceRequestNote =
          'Upload at least one DAMAGE_PHOTO so KITO can assess the damage before shipping a replacement or booking a technician.';
        target.activeRun = null;
        target.latestRun = run;
        target.updatedAt = now;

        pushTimeline(target, {
          category: 'AGENT_EVENT',
          eventType: 'EVIDENCE_REQUESTED',
          title: 'KITO requested a DAMAGE_PHOTO',
          detail: target.evidenceRequestNote,
          actorLabel: 'KITO Agent',
          occurredAt: now,
          metadata: { runId },
        });
        pushTimeline(target, {
          category: 'AGENT_EVENT',
          eventType: 'RUN_STATUS_CHANGED',
          title: 'Run status changed to NEEDS_INPUT',
          detail: 'Case moved to WAITING_FOR_EVIDENCE.',
          actorLabel: 'KITO Agent',
          occurredAt: now,
          metadata: { runId },
        });

        saveDb(db);
        return structuredClone(run);
      }

      const needsManualReview =
        forcedOutcome === 'MANUAL_REVIEW' ||
        (forcedOutcome === 'AUTO' && comp.warehouseStockTotal < target.affectedQuantity);

      if (needsManualReview) {
        run.status = 'NEEDS_MANUAL_REVIEW';
        run.currentStepLabel = 'Insufficient stock across all warehouses';
        run.failureCode = 'INSUFFICIENT_STOCK';
        run.failureMessage = `Available stock: ${comp.warehouseStockTotal}. Required quantity: ${target.affectedQuantity}.`;
        run.updatedAt = now;
        run.finishedAt = now;

        target.status = 'NEEDS_MANUAL_REVIEW';
        target.activeRun = null;
        target.latestRun = run;
        target.updatedAt = now;

        pushTimeline(target, {
          category: 'AGENT_EVENT',
          eventType: 'REPLANNING_STARTED',
          title: 'Checking alternative warehouses',
          detail: `Looking for alternative stock for ${comp.code}.`,
          actorLabel: 'KITO Agent',
          occurredAt: now,
          metadata: { runId },
        });
        pushTimeline(target, {
          category: 'AGENT_EVENT',
          eventType: 'REPLANNING_COMPLETED',
          title: 'No warehouse has sufficient stock',
          detail: `Total stock: ${comp.warehouseStockTotal}. Required quantity: ${target.affectedQuantity}.`,
          actorLabel: 'KITO Agent',
          occurredAt: now,
          metadata: { runId },
        });
        pushTimeline(target, {
          category: 'AGENT_EVENT',
          eventType: 'RUN_STATUS_CHANGED',
          title: 'Run ended in NEEDS_MANUAL_REVIEW',
          detail: 'Follow up manually or start a new investigation after restocking.',
          actorLabel: 'KITO Agent',
          occurredAt: now,
          metadata: { runId },
        });

        saveDb(db);
        return structuredClone(run);
      }

      // Produce valid resolution proposal
      const isTech = comp.replaceability === 'TECHNICIAN_REQUIRED';
      const proposalId = makeId('prop');
      const newProposal: ResolutionProposal = isTech
        ? {
            id: proposalId,
            caseId: target.id,
            runId,
            proposalType: 'SCHEDULE_TECHNICIAN',
            status: 'PENDING_APPROVAL',
            summary: `Book a technician in ${target.order.serviceArea} to service ${comp.name}.`,
            rationale: `Part ${comp.code} is marked TECHNICIAN_REQUIRED. It needs on-site installation and calibration by an authorised technician.`,
            supportingFacts: [
              `Part ${comp.code} was confirmed in the bill of materials for ${target.affectedProduct.sku}.`,
              `A technician slot is available in ${target.order.serviceArea}.`,
              `Affected quantity: ${target.affectedQuantity}.`,
            ],
            action: {
              slotId: 'slot_auto_01',
              technicianName: 'Arif Hidayat (Field Furniture Specialist)',
              serviceArea: target.order.serviceArea,
              scheduledDate: '2026-12-16',
              timeWindow: '13:00 - 15:00 WIB',
              componentId: comp.id,
              componentName: comp.name,
            },
            customerMessageDraft: `Hello ${target.order.contactName} (${target.order.customerCompany}), we verified your report for ${target.order.orderNumber}. A technician is scheduled for 16 December 2026, 13:00–15:00 WIB, pending supervisor approval.`,
            rejectionReason: null,
            reviewedByEmail: null,
            reviewedAt: null,
            createdAt: now,
          }
        : {
            id: proposalId,
            caseId: target.id,
            runId,
            proposalType: 'SHIP_REPLACEMENT_COMPONENT',
            status: 'PENDING_APPROVAL',
            summary: `Ship ${target.affectedQuantity} × ${comp.name} (${comp.code}) from Cikarang Hub.`,
            rationale: `Part ${comp.code} is marked SHIPPABLE_PART and can be fitted on-site. Cikarang Hub has sufficient stock (${comp.warehouseStockTotal} available).`,
            supportingFacts: [
              `Part ${comp.code} matches the bill of materials for ${target.affectedProduct.productName}.`,
              `Cikarang Hub has ${comp.warehouseStockTotal} in stock for this request of ${target.affectedQuantity}.`,
              target.evidences.length > 0
                ? `Evidence files verified: ${target.evidences.length}.`
                : 'Missing-part reports do not require additional damage photos.',
            ],
            action: {
              componentId: comp.id,
              componentCode: comp.code,
              componentName: comp.name,
              quantity: target.affectedQuantity,
              warehouseId: 'wh_cikarang',
              warehouseName: 'Gudang Cikarang Hub (JKT-EAST)',
              warehouseCity: 'Kab. Bekasi',
              availableStock: comp.warehouseStockTotal,
            },
            customerMessageDraft: `Hello ${target.order.contactName} (${target.order.customerCompany}), we verified your report for ${target.order.orderNumber}. We will ship ${target.affectedQuantity} × ${comp.name} from Cikarang Hub once a supervisor approves the request.`,
            rejectionReason: null,
            reviewedByEmail: null,
            reviewedAt: null,
            createdAt: now,
          };

      run.status = 'COMPLETED';
      run.currentStepLabel = 'Resolution proposed; waiting for supervisor approval';
      run.updatedAt = now;
      run.finishedAt = now;

      target.status = 'AWAITING_APPROVAL';
      target.proposal = newProposal;
      target.activeRun = null;
      target.latestRun = run;
      target.updatedAt = now;

      pushTimeline(target, {
        category: 'PROPOSAL_EVENT',
        eventType: 'PROPOSAL_CREATED',
        title: `Proposal created: ${newProposal.proposalType}`,
        detail: newProposal.summary,
        actorLabel: 'KITO Agent',
        occurredAt: now,
        metadata: { runId, proposalId },
      });
      pushTimeline(target, {
        category: 'AGENT_EVENT',
        eventType: 'RUN_STATUS_CHANGED',
        title: 'Run status changed to COMPLETED',
        detail: 'Case moved to AWAITING_APPROVAL.',
        actorLabel: 'KITO Agent',
        occurredAt: now,
        metadata: { runId },
      });

      saveDb(db);
      return structuredClone(run);
    }

    return structuredClone(run);
  },

  async approveProposal(session: AuthSession | null, proposalId: string): Promise<CaseDetail> {
    const auth = requireAuth(session);
    requireSupervisor(auth);
    await delay(260);

    const db = loadDb();
    const target = db.cases.find((c) => c.proposal?.id === proposalId);
    if (!target || !target.proposal) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Proposal not found.',
      });
    }

    if (target.proposal.status === 'STALE') {
      throw new SolvioApiError(409, {
        code: 'PROPOSAL_STALE',
        message: 'The proposal is STALE because stock or technician availability changed. Start a new investigation.',
      });
    }

    if (db.simulation.forceNextApproveStale) {
      db.simulation.forceNextApproveStale = false;
      const now = nowIso();
      target.proposal.status = 'STALE';
      target.proposal.staleReason =
        'Stock or technician availability changed during verification (409 PROPOSAL_STALE). The case returned to OPEN.';
      target.status = 'OPEN';
      target.updatedAt = now;

      pushTimeline(target, {
        category: 'PROPOSAL_EVENT',
        eventType: 'PROPOSAL_MARKED_STALE',
        title: 'Approval blocked: STALE proposal (409)',
        detail: target.proposal.staleReason,
        actorLabel: 'Transaction validation system',
        occurredAt: now,
      });

      saveDb(db);
      throw new SolvioApiError(409, {
        code: 'PROPOSAL_STALE',
        message: 'Source data changed after the proposal was created. The case returned to OPEN.',
      });
    }

    if (target.proposal.status !== 'PENDING_APPROVAL' || target.status !== 'AWAITING_APPROVAL') {
      throw new SolvioApiError(409, {
        code: 'CASE_INVALID_STATE',
        message: 'The proposal is not in PENDING_APPROVAL.',
      });
    }

    const now = nowIso();
    target.proposal.status = 'EXECUTED';
    target.proposal.reviewedByEmail = auth.user.email;
    target.proposal.reviewedAt = now;

    const actionId = makeId('act');
    let action: ResolutionAction;
    if (target.proposal.proposalType === 'SHIP_REPLACEMENT_COMPONENT') {
      const a = target.proposal.action as Extract<
        ResolutionProposal['action'],
        { warehouseId: string }
      >;
      action = {
        id: actionId,
        caseId: target.id,
        proposalId: target.proposal.id,
        status: 'IN_PROGRESS',
        actionType: 'SHIP_REPLACEMENT_COMPONENT',
        replacementRequest: {
          id: makeId('rep'),
          referenceCode: `RPL-CKR-${Math.floor(1000 + Math.random() * 9000)}`,
          componentCode: a.componentCode,
          componentName: a.componentName,
          quantity: a.quantity,
          warehouseName: a.warehouseName,
          status: 'REQUESTED',
          requestedAt: now,
          deliveredAt: null,
        },
        serviceBooking: null,
        createdAt: now,
        completedAt: null,
        completedByEmail: null,
      };
    } else {
      const a = target.proposal.action as Extract<
        ResolutionProposal['action'],
        { slotId: string }
      >;
      action = {
        id: actionId,
        caseId: target.id,
        proposalId: target.proposal.id,
        status: 'IN_PROGRESS',
        actionType: 'SCHEDULE_TECHNICIAN',
        replacementRequest: null,
        serviceBooking: {
          id: makeId('sb'),
          bookingReference: `SVC-${Math.floor(1000 + Math.random() * 9000)}`,
          technicianName: a.technicianName,
          serviceArea: a.serviceArea,
          scheduledDate: a.scheduledDate,
          timeWindow: a.timeWindow,
          status: 'BOOKED',
          bookedAt: now,
          completedAt: null,
        },
        createdAt: now,
        completedAt: null,
        completedByEmail: null,
      };
    }

    target.resolutionAction = action;
    target.status = 'ACTION_IN_PROGRESS';
    target.updatedAt = now;

    pushTimeline(target, {
      category: 'APPROVAL_EVENT',
      eventType: 'PROPOSAL_APPROVED',
      title: 'Supervisor approved the proposal',
      detail: `${auth.user.fullName} started ${target.proposal.proposalType}.`,
      actorLabel: `${auth.user.fullName} (Supervisor)`,
      occurredAt: now,
    });
    pushTimeline(target, {
      category: 'ACTION_EVENT',
      eventType: 'ACTION_IN_PROGRESS',
      title:
        action.replacementRequest
          ? `Replacement request ${action.replacementRequest.referenceCode} created (REQUESTED)`
          : `Service booking ${action.serviceBooking?.bookingReference} created (BOOKED)`,
      detail: 'Waiting for a supervisor to confirm completion.',
      actorLabel: 'Fulfilment system',
      occurredAt: now,
    });

    saveDb(db);
    return structuredClone(target);
  },

  async rejectProposal(
    session: AuthSession | null,
    proposalId: string,
    reason: string
  ): Promise<CaseDetail> {
    const auth = requireAuth(session);
    requireSupervisor(auth);
    await delay(240);

    if (reason.trim().length < 3) {
      throw new SolvioApiError(400, {
        code: 'VALIDATION_ERROR',
        message: 'Enter a reason for rejection of at least 3 characters.',
      });
    }

    const db = loadDb();
    const target = db.cases.find((c) => c.proposal?.id === proposalId);
    if (!target || !target.proposal) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Proposal not found.',
      });
    }
    if (target.proposal.status !== 'PENDING_APPROVAL') {
      throw new SolvioApiError(409, {
        code: 'CASE_INVALID_STATE',
        message: 'Only proposals in PENDING_APPROVAL can be rejected.',
      });
    }

    const now = nowIso();
    target.proposal.status = 'REJECTED';
    target.proposal.rejectionReason = reason.trim();
    target.proposal.reviewedByEmail = auth.user.email;
    target.proposal.reviewedAt = now;
    target.status = 'NEEDS_MANUAL_REVIEW';
    target.updatedAt = now;

    pushTimeline(target, {
      category: 'APPROVAL_EVENT',
      eventType: 'PROPOSAL_REJECTED',
      title: 'Supervisor rejected the proposal',
      detail: `Reason: ${reason.trim()}. Case moved to NEEDS_MANUAL_REVIEW.`,
      actorLabel: `${auth.user.fullName} (Supervisor)`,
      occurredAt: now,
    });

    saveDb(db);
    return structuredClone(target);
  },

  async markActionCompleted(session: AuthSession | null, actionId: string): Promise<CaseDetail> {
    const auth = requireAuth(session);
    requireSupervisor(auth);
    await delay(240);

    const db = loadDb();
    const target = db.cases.find((c) => c.resolutionAction?.id === actionId);
    if (!target || !target.resolutionAction) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Resolution action not found.',
      });
    }
    if (target.resolutionAction.status !== 'IN_PROGRESS') {
      throw new SolvioApiError(409, {
        code: 'CASE_INVALID_STATE',
        message: 'Only actions in IN_PROGRESS can be marked complete.',
      });
    }

    const now = nowIso();
    target.resolutionAction.status = 'COMPLETED';
    target.resolutionAction.completedAt = now;
    target.resolutionAction.completedByEmail = auth.user.email;

    if (target.resolutionAction.replacementRequest) {
      target.resolutionAction.replacementRequest.status = 'DELIVERED';
      target.resolutionAction.replacementRequest.deliveredAt = now;
    }
    if (target.resolutionAction.serviceBooking) {
      target.resolutionAction.serviceBooking.status = 'COMPLETED';
      target.resolutionAction.serviceBooking.completedAt = now;
    }

    target.status = 'RESOLVED';
    target.updatedAt = now;

    pushTimeline(target, {
      category: 'ACTION_EVENT',
      eventType: 'ACTION_MARKED_COMPLETED',
      title: target.resolutionAction.replacementRequest
        ? 'Parts shipment marked DELIVERED'
        : 'Technician visit marked COMPLETED',
      detail: 'The case is now RESOLVED and a supervisor can close it.',
      actorLabel: `${auth.user.fullName} (Supervisor)`,
      occurredAt: now,
    });

    saveDb(db);
    return structuredClone(target);
  },

  async closeCase(session: AuthSession | null, caseId: string): Promise<CaseDetail> {
    const auth = requireAuth(session);
    requireSupervisor(auth);
    await delay(200);

    const db = loadDb();
    const target = db.cases.find((c) => c.id === caseId);
    if (!target) {
      throw new SolvioApiError(404, {
        code: 'NOT_FOUND',
        message: 'Case not found.',
      });
    }
    if (target.status !== 'RESOLVED') {
      throw new SolvioApiError(409, {
        code: 'CASE_INVALID_STATE',
        message: 'Only cases in RESOLVED can be closed.',
      });
    }

    const now = nowIso();
    target.status = 'CLOSED';
    target.closedAt = now;
    target.updatedAt = now;

    pushTimeline(target, {
      category: 'CASE_EVENT',
      eventType: 'CASE_CLOSED',
      title: 'Case closed (CLOSED)',
      detail: 'The parts resolution is complete and the case has been archived.',
      actorLabel: `${auth.user.fullName} (Supervisor)`,
      occurredAt: now,
    });

    saveDb(db);
    return structuredClone(target);
  },
};

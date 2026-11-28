import { BotType } from '../../types';

export interface AutomationJobRecord {
  job_id: string;
  bot_id: string;
  bot_type: BotType;
  bot_name: string;
  request_id: string | null;
  document_id: string | null;
  status: string;
  priority: number;
  attempts: number;
  max_attempts: number;
  idempotency_key: string;
  payload: string | null;
  scheduled_at: string;
  started_at: string | null;
}

/**
 * Thrown by a bot when a job is not ready to run yet (for example, document
 * verification waiting for every intake job). The runner releases the job
 * without consuming a retry attempt and schedules it for a later poll.
 */
export class JobDeferredError extends Error {
  constructor(message: string, public readonly delaySeconds = 3) {
    super(message);
    this.name = 'JobDeferredError';
  }
}

export interface EnqueueInput {
  botType: BotType;
  requestId?: string | null;
  documentId?: string | null;
  idempotencyKey: string;
  payload?: Record<string, unknown>;
  priority?: number;
  maxAttempts?: number;
}

export interface BotExecutionContext {
  job: AutomationJobRecord;
  payload: Record<string, any>;
  log: (message: string) => void;
  enqueue: (input: EnqueueInput) => string;
}

export interface AutomationBotModule {
  type: BotType;
  execute(context: BotExecutionContext): Promise<Record<string, unknown> | void>;
}

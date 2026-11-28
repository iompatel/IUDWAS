import React from 'react';
import { Check, Circle, FileCheck2, FileOutput, ScanText, Send } from 'lucide-react';
import { RequestStage, RequestStatus } from '../../types';
import { AppleBadge } from './AppleBadge';

const STAGES: Array<{ key: RequestStage; label: string; icon: React.ElementType }> = [
  { key: 'SUBMISSION', label: 'Submitted', icon: Send },
  { key: 'DEPT_VERIFICATION', label: 'Verification', icon: ScanText },
  { key: 'FACULTY_APPROVAL', label: 'Approval', icon: FileCheck2 },
  { key: 'CERTIFICATE', label: 'Generation', icon: FileOutput },
  { key: 'COMPLETED', label: 'Ready', icon: Check },
];

export const requestStatusBadge = (status: RequestStatus) => {
  const map: Record<RequestStatus, { variant: React.ComponentProps<typeof AppleBadge>['variant']; label: string }> = {
    DRAFT: { variant: 'gray', label: 'Draft' },
    SUBMITTED: { variant: 'blue', label: 'Submitted' },
    VALIDATING: { variant: 'purple', label: 'Processing' },
    NEEDS_CORRECTION: { variant: 'orange', label: 'Correction Required' },
    PENDING_DEPT_REVIEW: { variant: 'orange', label: 'Department Review' },
    PENDING_APPROVAL: { variant: 'indigo', label: 'Faculty Approval' },
    APPROVED: { variant: 'green', label: 'Approved' },
    REJECTED: { variant: 'red', label: 'Rejected' },
    GENERATING: { variant: 'purple', label: 'Generating' },
    READY: { variant: 'green', label: 'Ready' },
    CLOSED: { variant: 'gray', label: 'Closed' },
    FAILED: { variant: 'red', label: 'System Attention' },
  };
  const item = map[status] || { variant: 'gray' as const, label: status };
  return <AppleBadge variant={item.variant} dot>{item.label}</AppleBadge>;
};

interface WorkflowProgressProps {
  stage: RequestStage;
  status: RequestStatus;
  compact?: boolean;
}

export const WorkflowProgress: React.FC<WorkflowProgressProps> = ({ stage, status, compact = false }) => {
  const currentIndex = STAGES.findIndex((item) => item.key === stage);
  const stopped = status === 'REJECTED' || status === 'NEEDS_CORRECTION' || status === 'FAILED';

  return (
    <div aria-label={`Workflow progress: ${Math.max(1, currentIndex + 1)} of ${STAGES.length}`}>
      <div className="flex items-start" role="list">
        {STAGES.map((item, index) => {
          const completed = !stopped && index < currentIndex;
          const current = index === currentIndex;
          const Icon = completed ? Check : item.icon || Circle;
          return (
            <React.Fragment key={item.key}>
              <div className="flex flex-col items-center min-w-0" role="listitem" aria-current={current ? 'step' : undefined}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors ${
                  completed ? 'bg-apple-green text-white border-apple-green' :
                  current ? stopped ? 'bg-apple-orange/15 text-apple-orange border-apple-orange/30' : 'bg-apple-blue text-white border-apple-blue' :
                  'bg-black/[0.03] dark:bg-white/[0.06] text-neutral-400 border-black/10 dark:border-white/10'
                }`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>
                {!compact && (
                  <span className={`mt-1.5 text-[10px] sm:text-[11px] text-center leading-tight ${current ? 'font-bold text-neutral-900 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'}`}>
                    {item.label}
                  </span>
                )}
              </div>
              {index < STAGES.length - 1 && (
                <div className={`h-0.5 flex-1 mt-4 mx-1 rounded-full ${index < currentIndex && !stopped ? 'bg-apple-green' : 'bg-black/10 dark:bg-white/10'}`} aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </div>
      <span className="sr-only" role="status" aria-atomic="true">
        {status.replace(/_/g, ' ')}. Step {Math.max(1, currentIndex + 1)} of {STAGES.length}.
      </span>
    </div>
  );
};

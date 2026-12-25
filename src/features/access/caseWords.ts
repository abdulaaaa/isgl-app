// How an answer to one of the CASE_FORMS questions reads.
import { CASE_FORMS, type CaseKind } from '../../../shared/cases';
import { timeLabel } from '../../ui/time';
import { shortDate } from '../access-admin/words';

export function caseAnswer(
  kind: CaseKind,
  key: string,
  answer: string | undefined,
  now: Date,
): string | null {
  const q = CASE_FORMS[kind].questions.find((x) => x.key === key);
  if (!q || !answer) return null;
  switch (q.type) {
    case 'choice':
      return q.options.find((o) => o.key === answer)?.label ?? null;
    case 'date':
      return shortDate(answer, now);
    case 'time':
      return timeLabel(answer);
    case 'money':
      return `$${answer}`;
    default:
      return answer;
  }
}

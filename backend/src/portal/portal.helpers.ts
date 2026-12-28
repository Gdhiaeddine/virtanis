import crypto from 'node:crypto';
import type {
  ActivityEvent,
  DnsRecordType,
  TicketDepartment,
  TicketPriority,
  TicketRecord,
} from './portal.types.js';

/** Prepends a fresh activity event to the snapshot's feed (capped at 25). */
export function addActivity(
  snap: { user: { id: string }; activities: ActivityEvent[] },
  type: ActivityEvent['type'],
  title: string,
  detail: string,
): ActivityEvent[] {
  const event: ActivityEvent = {
    id: `act_${crypto.randomBytes(4).toString('hex')}`,
    userId: snap.user.id,
    type,
    title,
    detail,
    createdAt: new Date().toISOString(),
  };
  return [event, ...snap.activities].slice(0, 25);
}

/** Returns an error message when a DNS record payload is invalid, else null. */
export function validateDnsRecordInput(input: {
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}): string | null {
  const allowed: DnsRecordType[] = [
    'A',
    'AAAA',
    'CNAME',
    'MX',
    'TXT',
    'SRV',
    'CAA',
  ];
  if (!allowed.includes(input.type)) return 'Unsupported DNS record type.';
  if (!input.name.trim()) return 'Record host/name is required.';
  if (!input.value.trim()) return 'Record value is required.';
  if (input.ttl < 60 || input.ttl > 86400)
    return 'TTL must be between 60 and 86400 seconds.';
  if (input.type === 'A') {
    const parts = input.value.trim().split('.');
    if (
      parts.length !== 4 ||
      parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)
    ) {
      return 'A record value must be a valid IPv4 address.';
    }
  }
  if (
    input.type === 'AAAA' &&
    !/^[0-9a-fA-F:]+$/.test(input.value.trim())
  ) {
    return 'AAAA record value must be a valid IPv6 address.';
  }
  if (
    (input.type === 'CNAME' || input.type === 'MX') &&
    !/^[a-zA-Z0-9._-]+$/.test(input.value.trim())
  ) {
    return `${input.type} record value must be a valid hostname.`;
  }
  if (
    input.type === 'CAA' &&
    !/^\d+\s+(issue|issuewild|iodef)\s+.+$/i.test(input.value.trim())
  ) {
    return 'CAA record must follow "<flags> <issue|issuewild|iodef> <value>".';
  }
  if (
    (input.type === 'MX' || input.type === 'SRV') &&
    (input.priority === undefined || input.priority < 0)
  ) {
    return `${input.type} record requires a valid non-negative priority.`;
  }
  return null;
}

/** Builds a portal ticket with its opening reply, without persisting it. */
export function makePortalTicket(input: {
  userId: string;
  authorName: string;
  subject: string;
  department: TicketDepartment;
  relatedService?: string;
  priority: TicketPriority;
  message: string;
  attachmentName?: string;
}): TicketRecord {
  const now = new Date().toISOString();
  return {
    id: `tkt_${crypto.randomBytes(5).toString('hex')}`,
    ticketNumber: `TKT-${Math.floor(5000 + Math.random() * 4999)}`,
    userId: input.userId,
    subject: input.subject.trim(),
    department: input.department,
    relatedService: input.relatedService?.trim() || undefined,
    priority: input.priority,
    status: 'Open',
    createdAt: now,
    updatedAt: now,
    replies: [
      {
        id: `rep_${crypto.randomBytes(4).toString('hex')}`,
        authorName: input.authorName,
        authorRole: 'customer',
        message: input.message.trim(),
        attachmentName: input.attachmentName?.trim() || undefined,
        createdAt: now,
      },
    ],
  };
}

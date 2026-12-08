/** POST /api/tickets request body. */
export interface CreateTicketDto {
  subject?: string;
  message?: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'answered';
  createdAt: string;
}

/** Input for opening a support ticket. */
export interface CreateTicketInput {
  userId: string;
  email: string;
  subject: string;
  message: string;
}

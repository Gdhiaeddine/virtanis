import 'dotenv/config';

const { orm } = await import('./dist/prisma/orm.js');
const { db } = await import('./dist/prisma/db.js');

const show = (label, value) =>
  console.log(label, '=>', typeof value, JSON.stringify(value)?.slice(0, 160));

try {
  const domain = await orm.Domain.where({}).first();
  show('Domain.contacts', domain?.contacts);
  show('Domain.nameservers', domain?.nameservers);

  const customer = await orm.AdminCustomer.where({}).first();
  show('AdminCustomer.internalNotes', customer?.internalNotes);

  const ticket = await orm.AdminTicket.where({}).first();
  show('AdminTicket.messages', ticket?.messages);
  show('AdminTicket fields', Object.keys(ticket ?? {}));

  const task = await orm.ScheduledTask.where({}).first();
  show('ScheduledTask.payload', task?.payload);
  show('ScheduledTask fields', Object.keys(task ?? {}));

  const product = await orm.Product.where({}).first();
  show('Product.specs', product?.specs);
  show('Product.features', product?.features);
  console.log('product.id/slug', product?.id, product?.slug);

  const vps = await orm.VpsServer.where({}).first();
  show('VpsServer.additionalIps', vps?.additionalIps);

  const adminVps = await orm.AdminVps.where({}).first();
  show('AdminVps.nameservers?', adminVps?.nameservers ?? 'n/a');

  const staff = await orm.StaffMember.where({}).all();
  console.log('staff:', staff.map((s) => `${s.id}:${s.email}:${s.role}`).join(' | '));

  const tickets = await orm.Ticket.where({}).all();
  console.log(
    'portal tickets:',
    tickets.map((t) => `${t.id}:${t.uuid}:${t.ticketNumber}:${t.userId}`).join(' | '),
  );

  const replies = await orm.TicketReply.where({}).all();
  console.log('replies:', replies.length);

  const adminTickets = await orm.AdminTicket.where({}).all();
  console.log(
    'admin tickets:',
    adminTickets
      .map((t) => `${t.id}:${t.ticketNumber}:${t.customerId}:${t.ticketId}`)
      .join(' | '),
  );
} catch (error) {
  console.error('PROBE FAILED', error?.code ?? '', error?.message);
  process.exitCode = 1;
} finally {
  await db.close();
}

export function rp(n: number | string | null | undefined): string {
  const num = Number(n || 0);
  return 'Rp' + num.toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

export function dt(value: string | Date | null | undefined): string {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusClass(status: string): string {
  switch (status) {
    case 'paid':
      return 'badge green';
    case 'invoiced':
      return 'badge amber';
    case 'cancelled':
      return 'badge red';
    case 'open':
      return 'badge red';
    case 'resolved':
      return 'badge green';
    default:
      return 'badge';
  }
}

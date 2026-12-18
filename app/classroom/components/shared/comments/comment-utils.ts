export function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'NU'
  );
}

export function formatCommentDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function getAvatarUrl(path: string | null): string | null {
  if (!path) return null;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) return null;
  return `${baseUrl.replace(/\/$/, '')}/storage/v1/object/public/avatars/${path.split('/').map(encodeURIComponent).join('/')}`;
}

export async function getApiErrorMessage(response: Response): Promise<string> {
  const data = await response.json().catch(() => null);
  return (
    data?.message || data?.error_message || data?.error || `Request failed (${response.status})`
  );
}

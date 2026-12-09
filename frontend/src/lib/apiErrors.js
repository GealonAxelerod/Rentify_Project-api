export async function getApiErrorMessage(response, fallback) {
  const data = await response.json().catch(() => ({}));
  const validationMessage = Object.values(data.errors || {})
    .flat()
    .find(message => typeof message === 'string' && message.length > 0);

  const statusMessage = response.status === 401
    ? 'Your session has expired or is unauthorized. Please sign in again.'
    : response.status === 403
      ? 'You do not have permission to perform this action.'
      : null;

  return data.error || data.message || validationMessage || data.title || statusMessage || fallback;
}

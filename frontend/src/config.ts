const configuredApiUrl = import.meta.env.VITE_API_BASE_URL

export const API_BASE_URL = configuredApiUrl
  ? configuredApiUrl.replace(/\/+$/, '')
  : ''

export const API_STATUS_URL = `${API_BASE_URL}/api/v1/status`

import { z } from 'zod'

// Keep HTTP, dashboard links and WS on the same loopback address.
export const localPort = z.coerce.number().int().min(1).max(65535).default(5173)

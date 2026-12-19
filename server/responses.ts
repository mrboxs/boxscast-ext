// Session responses may contain credentials, even on a failed exchange.
export function sessionResponses() {
	const headers = new Headers({ 'Cache-Control': 'no-store' })
	return {
		headers,
		text: (message: string, status: number) =>
			new Response(message, { status, headers }),
		json: (data: unknown, status = 200) =>
			Response.json(data, { status, headers }),
	}
}

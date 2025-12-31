// API route to proxy generation requests with extended timeout
// Next.js rewrites have limited timeout control, so we use a custom route

export const maxDuration = 300; // 5 minutes (Vercel/Next.js edge runtime)

export async function POST(request) {
  const url = new URL(request.url);
  const asyncParam = url.searchParams.get('async');

  const targetUrl = `http://localhost:5000/api/mythic/generate${asyncParam ? `?async=${asyncParam}` : ''}`;

  try {
    const body = await request.json();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 300000); // 5 min timeout

    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': request.headers.get('X-Request-ID') || `proxy-${Date.now()}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const data = await response.json();

    return Response.json(data, {
      status: response.status,
      headers: {
        'X-Request-ID': response.headers.get('X-Request-ID') || '',
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      return Response.json(
        { error: 'Generation request timed out after 5 minutes' },
        { status: 504 }
      );
    }

    console.error('[API Proxy] Generation error:', error.message);
    return Response.json(
      { error: error.message || 'Failed to proxy request' },
      { status: 502 }
    );
  }
}

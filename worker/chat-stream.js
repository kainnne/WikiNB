const headers = { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' };

function frame(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function streamError(error, status) {
  return new Response(frame('error', { error, status }), { status, headers });
}

// Continue through the normal usage writes even if the visitor closes the tab.
export function streamAnswer(run, ctx, trace) {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      function send(event, data) {
        if (!cancelled) controller.enqueue(encoder.encode(frame(event, data)));
      }
      async function produce() {
        let sentText = false;
        try {
          const response = await run(text => {
            sentText = true;
            send('delta', { text });
          });
          const result = await response.json();
          if (response.ok) {
            if (!sentText) send('delta', { text: result.answer });
            send('done', result);
          } else {
            send('error', { ...result, status: response.status });
          }
        } catch (error) {
          console.error('Guest AI stream failed', error);
          send('error', { error: `Kain³e AI 暫時無法回應，請稍後再試。（追溯碼 ${trace}）`, trace, status: 500 });
        } finally {
          if (!cancelled) controller.close();
        }
      }
      const task = produce();
      ctx?.waitUntil?.(task);
    },
    cancel() { cancelled = true; },
  });
  return new Response(body, { headers });
}

// Stands in for the private records Worker, so tests can add and change records.
export default {
  async fetch(request, env) {
    const file = await env.FILES.get(new URL(request.url).pathname.slice(1));
    return file ? new Response(file.body) : new Response(null, { status: 404 });
  },
};

import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const handoff_id = String(form.get('handoff_id') || '');
  const reply = String(form.get('reply') || '');

  if (!handoff_id || !reply) {
    return NextResponse.json({ error: 'handoff_id and reply are required' }, { status: 400 });
  }

  const target = process.env.N8N_APPROVE_URL;
  if (!target) {
    return NextResponse.json({ error: 'N8N_APPROVE_URL not configured' }, { status: 500 });
  }

  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handoff_id, reply }),
    });
    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json({ error: 'n8n approve failed', detail: text }, { status: 502 });
    }
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }

  return NextResponse.redirect(new URL('/handoffs', req.url), 303);
}
